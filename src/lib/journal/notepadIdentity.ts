import { journalSketchStoragePath } from "./sketchAsset";
import { pendingJournalSketchKey } from "./pendingJournalSketch";

export type LibraryNotepad = {
  kind: "handwritten"; id: string; entryId: string; journalId: string | null;
  storagePath: string; title: string; source: string; linked: boolean; date: string; url?: string;
};
export type LibraryTypedNote = { kind: "typed"; id: string; entryId: string; title: string; date: string; body: string };
export type NotesLibraryItem = LibraryNotepad | LibraryTypedNote;
export type Capture = {
  entryId: string; journalId: string | null; storagePath: string; draftKey: string;
  newEntry: boolean; date: string; backgroundUrl?: string;
};
const CAPTURE_PREFIX = "yb-notepad-capture-v1:";
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function notepadHref(id: string) { return "/journal/notes?notepad=" + encodeURIComponent(id); }
export function journalHandwritingHref(journalId?: string | null) {
  const params = new URLSearchParams({ capture: "handwritten", destination: "journal" });
  if (journalId) params.set("journalId", journalId);
  return "/journal/notes?" + params;
}
export function notepadDraftKey(userId: string, entryId: string, path: string) {
  return pendingJournalSketchKey(userId, entryId) + ":" + journalSketchStoragePath(userId, entryId, path);
}
export function createNotepadCapture(userId: string, journalId: string): Capture {
  const entryId = crypto.randomUUID(), id = crypto.randomUUID();
  const storagePath = journalSketchStoragePath(userId, entryId, `${userId}/${entryId}/sketch-${id}.png`);
  return { entryId, journalId, storagePath, draftKey: notepadDraftKey(userId, entryId, storagePath), newEntry: true, date: new Date().toISOString() };
}
export function rememberCapture(userId: string, capture: Capture) {
  // Routing only: no ink, title, or temporary signed URL in this manifest.
  const metadata = { entryId: capture.entryId, journalId: capture.journalId, storagePath: capture.storagePath,
    draftKey: capture.draftKey, newEntry: capture.newEntry, date: capture.date };
  try { localStorage.setItem(CAPTURE_PREFIX + userId + ":" + capture.draftKey, JSON.stringify(metadata)); } catch { /* vector/PNG recovery remains separate */ }
}
export function recallCapture(userId: string, key: string): Capture | null {
  try {
    const raw = localStorage.getItem(CAPTURE_PREFIX + userId + ":" + key);
    if (!raw) return null;
    const c = JSON.parse(raw) as Capture;
    if (!UUID.test(c.entryId) || !c.journalId || !UUID.test(c.journalId) || c.draftKey !== key || !c.newEntry ||
      !Number.isFinite(Date.parse(c.date))) return null;
    if (c.storagePath !== journalSketchStoragePath(userId, c.entryId, c.storagePath) ||
      key !== notepadDraftKey(userId, c.entryId, c.storagePath)) return null;
    return c;
  } catch { return null; }
}
export function forgetCapture(userId: string, key: string) {
  try { localStorage.removeItem(CAPTURE_PREFIX + userId + ":" + key); } catch { /* recoverable */ }
}

export function mergeLibraryItems(old: NotesLibraryItem[], incoming: NotesLibraryItem[]) {
  const all = [...new Map([...old, ...incoming].map(n => [n.kind + ":" + n.id, n])).values()];
  const owners = new Set(all.filter(n => n.kind === "handwritten").map(n => n.entryId));
  return all.filter(n => n.kind !== "typed" || !owners.has(n.entryId) || Boolean(n.body.trim()))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}
