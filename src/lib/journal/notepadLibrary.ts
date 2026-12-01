import { supabase } from "@/integrations/supabase/client";
import { fetchJournalEntryListPage } from "./entryListQuery";
import { entryDisplayTitle, isFailedHandwritingTitle, stripFailedSketchTranscription } from "./entryDisplay";
import { getSignedPhotoUrls, getSignedPhotoUrl } from "./photos";
import { isJournalSketchAsset, journalSketchStoragePath, refreshedSketchPreviewUrl } from "./sketchAsset";
import { autosaveSketchPhoto } from "./sketchPhotos";
import { journalEncryptionRequired, insertJournalEntry } from "./journalEntryDb";
import { journalEntryWasDeleted } from "./journalDraftStorage";
import { localDateKey } from "./localDate";
import { useJournalVaultStore } from "@/stores/journalVaultStore";
import { loadSketchDraft, listSketchDraftKeys } from "./sketchDraft";
import { listPendingJournalSketchKeys, loadPendingJournalSketch, savePendingJournalSketch, clearPendingJournalSketch } from "./pendingJournalSketch";
import { notepadDraftKey, forgetCapture, recallCapture, type Capture, type LibraryNotepad, type NotesLibraryItem } from "./notepadIdentity";
import type { Journal } from "./journals";

export const NOTEPAD_PAGE_SIZE = 60;
export type RecoveryItem = { key: string; date: string; pageCount?: number };

async function assertOwner(userId: string) {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (data.session?.user.id !== userId || useJournalVaultStore.getState().locking) throw new Error("Journal access changed. Reopen Notes.");
}
async function ensureUnprotected(userId: string, journalId: string | null) {
  if (await journalEncryptionRequired(userId, journalId)) throw new Error("Protected notebooks must be opened from their original journal.");
}
function labelSource(journal: Journal | undefined, notesId: string, entryJournal: string | null) {
  if (entryJournal === notesId) return "Standalone note";
  if (journal?.source_kind === "artifact") return "Artifact · " + journal.name;
  return "Journal" + (journal?.name ? " · " + journal.name : "");
}

export async function loadNotepadLibraryPage(userId: string, notesId: string, journals: Journal[], offset: number, signal?: AbortSignal) {
  await assertOwner(userId);
  const epoch = useJournalVaultStore.getState().lockEpoch;
  const { data: profile, error: profileError } = await supabase.from("profiles").select("journal_e2e_enabled").eq("user_id", userId).maybeSingle();
  if (profileError) throw profileError;
  const protectedIds = new Set(journals.filter(j => j.e2e_required || j.source_kind === "private").map(j => j.id));
  let request = supabase.from("journal_photos")
    .select("id,entry_id,storage_path,created_at,journal_entries!inner(id,user_id,journal_id,title,entry_at_ts,updated_at,entry_kind,e2e_encrypted)")
    .eq("user_id", userId).eq("journal_entries.user_id", userId).eq("journal_entries.e2e_encrypted", false)
    .like("storage_path", "%/sketch-%.png").order("created_at", { ascending: false }).order("id", { ascending: false })
    .range(offset, offset + NOTEPAD_PAGE_SIZE - 1);
  if (signal) request = request.abortSignal(signal);
  const [photos, typed, refs] = await Promise.all([
    request,
    fetchJournalEntryListPage(supabase, { userId, journalId: notesId, offset, limit: NOTEPAD_PAGE_SIZE, sortUpdated: true, signal }),
    supabase.from("journal_entry_links").select("target_ref").eq("user_id", userId).eq("target_kind", "entry")
      .contains("target_ref", { link_type: "notepad" }).limit(1000),
  ]);
  if (photos.error) throw photos.error;
  if (refs.error) throw refs.error;
  const linkedIds = new Set((refs.data ?? []).map(r => String((r.target_ref as Record<string, unknown>)?.notepad_id ?? "")));
  const handwritten: LibraryNotepad[] = [];
  for (const photo of photos.data ?? []) {
    const row = photo.journal_entries;
    if (profile?.journal_e2e_enabled || !row || row.user_id !== userId || row.e2e_encrypted || row.entry_kind === "vent" ||
      (row.journal_id && protectedIds.has(row.journal_id)) || !isJournalSketchAsset(photo.storage_path)) continue;
    // Unknown source journals fail closed; don't sign a potentially protected attachment.
    const journal = journals.find(j => j.id === row.journal_id);
    if (row.journal_id && !journal) continue;
    try { journalSketchStoragePath(userId, photo.entry_id, photo.storage_path); } catch { continue; }
    handwritten.push({ kind: "handwritten", id: photo.id, entryId: photo.entry_id, journalId: row.journal_id,
      storagePath: photo.storage_path, title: row.title?.trim() && !isFailedHandwritingTitle(row.title) ? row.title.trim() : "Notepad",
      source: labelSource(journal, notesId, row.journal_id), linked: row.journal_id !== notesId || linkedIds.has(photo.id),
      date: row.updated_at || row.entry_at_ts || photo.created_at });
  }
  await assertOwner(userId);
  if (useJournalVaultStore.getState().lockEpoch !== epoch) throw new Error("Journal access changed.");
  const urls = await getSignedPhotoUrls(handwritten.map(n => n.storagePath));
  const items: NotesLibraryItem[] = [
    ...handwritten.map(n => ({ ...n, url: urls[n.storagePath] })),
    ...typed.rows.filter(r => !r.contentLocked && !r.e2e_encrypted && !profile?.journal_e2e_enabled && r.entry_kind !== "vent")
      .map(r => ({ kind: "typed" as const, id: r.id, entryId: r.id, title: entryDisplayTitle(r) || "Untitled note",
        body: stripFailedSketchTranscription(r.body ?? ""), date: r.updated_at || r.entry_at_ts })),
  ];
  await assertOwner(userId);
  if (useJournalVaultStore.getState().lockEpoch !== epoch) throw new Error("Journal access changed.");
  return { items, hasMore: (!profile?.journal_e2e_enabled && (photos.data?.length ?? 0) === NOTEPAD_PAGE_SIZE) || typed.hasMore,
    protectedNotes: Boolean(profile?.journal_e2e_enabled) || protectedIds.size > 0 };
}

export async function openLibraryNotepad(userId: string, notepadId: string): Promise<Capture> {
  await assertOwner(userId);
  const { data: photo, error } = await supabase.from("journal_photos")
    .select("id,entry_id,storage_path,journal_entries!inner(user_id,journal_id,e2e_encrypted,entry_kind,entry_at_ts)")
    .eq("id", notepadId).eq("user_id", userId).eq("journal_entries.user_id", userId).maybeSingle();
  if (error) throw error;
  const row = photo?.journal_entries;
  if (!photo || !row || row.e2e_encrypted || row.entry_kind === "vent") throw new Error("This notepad is unavailable here. Open it from its original journal.");
  await ensureUnprotected(userId, row.journal_id);
  const storagePath = journalSketchStoragePath(userId, photo.entry_id, photo.storage_path);
  const url = await getSignedPhotoUrl(storagePath);
  if (!url) throw new Error("The saved notepad could not be loaded. No blank replacement was opened.");
  await assertOwner(userId);
  return { entryId: photo.entry_id, journalId: row.journal_id, storagePath,
    draftKey: notepadDraftKey(userId, photo.entry_id, storagePath), newEntry: false, date: row.entry_at_ts,
    backgroundUrl: refreshedSketchPreviewUrl(url) };
}

/** Allocate identity first; create the backing entry only when ink is actually saved. */
export async function saveLibraryNotepad(userId: string, capture: Capture, file: File) {
  await assertOwner(userId);
  await ensureUnprotected(userId, capture.journalId);
  journalSketchStoragePath(userId, capture.entryId, capture.storagePath);
  await savePendingJournalSketch(capture.draftKey, file);
  if (await journalEntryWasDeleted(userId, capture.entryId)) throw new Error("This entry was deleted. Recover the handwriting as a new note.");
  const read = () => supabase.from("journal_entries").select("id,journal_id,e2e_encrypted,entry_kind")
    .eq("id", capture.entryId).eq("user_id", userId).maybeSingle();
  const existing = await read();
  if (existing.error) throw existing.error;
  let owner = existing.data;
  if (!owner && capture.newEntry) {
    const now = new Date(capture.date);
    const created = await insertJournalEntry(userId, { id: capture.entryId, journal_id: capture.journalId,
      title: null, body: "", tags: [], entry_at_ts: now.toISOString(), entry_at: localDateKey(now), analyze_for_mirror: false });
    if (created.error && created.error.code !== "23505") throw created.error;
    const confirmed = await read();
    if (confirmed.error) throw confirmed.error;
    owner = confirmed.data;
  }
  if (!owner || owner.e2e_encrypted || owner.entry_kind === "vent" || owner.journal_id !== capture.journalId)
    throw new Error("The original journal changed or is protected. Your recovery copy is retained.");
  await assertOwner(userId);
  await autosaveSketchPhoto(userId, capture.entryId, file, capture.storagePath);
  await clearPendingJournalSketch(capture.draftKey);
  forgetCapture(userId, capture.draftKey);
  window.dispatchEvent(new Event("yourbible:journal-attachments-recovered"));
}

export async function listNotepadRecovery(userId: string): Promise<RecoveryItem[]> {
  await assertOwner(userId);
  if (await journalEncryptionRequired(userId, null)) return [];
  const keys = new Set([...listSketchDraftKeys(userId), ...await listPendingJournalSketchKeys(userId)]);
  const items: RecoveryItem[] = [];
  for (const key of keys) {
    const remembered = recallCapture(userId, key);
    if (remembered) {
      if (await journalEncryptionRequired(userId, remembered.journalId)) continue;
    } else {
      const ownerId = key.slice(userId.length + 1).split(":")[0];
      if (/^[a-f0-9-]{36}$/i.test(ownerId)) {
        const { data: owner, error } = await supabase.from("journal_entries")
          .select("journal_id,entry_kind,e2e_encrypted").eq("id", ownerId).eq("user_id", userId).maybeSingle();
        if (error) continue;
        if (!owner || owner.e2e_encrypted || owner.entry_kind === "vent" ||
            await journalEncryptionRequired(userId, owner.journal_id)) continue;
      }
    }
    const draft = loadSketchDraft(key);
    const hasInk = Boolean(draft?.strokes.length || draft?.notebook?.pages.some(p => p.strokes.length || p.backgroundImageDataUrl));
    const png = hasInk ? null : await loadPendingJournalSketch(key);
    if (hasInk || png) items.push({ key, date: draft?.updatedAt ?? new Date(png?.lastModified ?? 0).toISOString(), pageCount: draft?.notebook?.pages.length });
  }
  await assertOwner(userId);
  return items.sort((a, b) => b.date.localeCompare(a.date));
}

/** Explicit references share a document identity instead of duplicating files. */
export async function linkLibraryNotepad(userId: string, notepadId: string, targetEntryId: string) {
  await assertOwner(userId);
  const { data: photo, error } = await supabase.from("journal_photos")
    .select("id,entry_id,storage_path,journal_entries!inner(user_id,journal_id,e2e_encrypted,entry_kind)")
    .eq("id", notepadId).eq("user_id", userId).eq("journal_entries.user_id", userId).maybeSingle();
  if (error) throw error;
  const source = photo?.journal_entries;
  if (!photo || !source || source.e2e_encrypted || source.entry_kind === "vent") throw new Error("This note cannot be linked.");
  journalSketchStoragePath(userId, photo.entry_id, photo.storage_path);
  await ensureUnprotected(userId, source.journal_id);
  const { data: target, error: targetError } = await supabase.from("journal_entries").select("id,journal_id,e2e_encrypted,entry_kind")
    .eq("id", targetEntryId).eq("user_id", userId).maybeSingle();
  if (targetError) throw targetError;
  if (!target || target.e2e_encrypted || target.entry_kind === "vent") throw new Error("This journal entry cannot receive a notepad link.");
  await ensureUnprotected(userId, target.journal_id);
  if (target.id === photo.entry_id) return;
  const ref = { entry_id: photo.entry_id, notepad_id: photo.id, link_type: "notepad" };
  const { data: already, error: readError } = await supabase.from("journal_entry_links").select("id")
    .eq("user_id", userId).eq("entry_id", target.id).eq("target_kind", "entry").contains("target_ref", ref).limit(1);
  if (readError) throw readError;
  if (already?.length) return;
  await assertOwner(userId);
  const { error: insertError } = await supabase.from("journal_entry_links").insert({
    user_id: userId, entry_id: target.id, target_kind: "entry", target_ref: ref,
  });
  if (insertError) throw insertError;
}
