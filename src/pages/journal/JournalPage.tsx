import { notifyJournalListEntrySaved } from "@/lib/journal/journalListUpdates";
import type { JournalSnapshot } from "@/lib/journal/journalSaveQueue";
import { JournalMediaRetry } from "@/components/journal/JournalMediaRetry";
import { useJournalListController } from "@/hooks/useJournalListController";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Mic, PenLine, Search, Video } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import JournalShell from "@/components/journal/JournalShell";
import JournalsRail from "@/components/journal/JournalsRail";
import JournalDeskLayout from "@/components/journal/JournalDeskLayout";
import EntryListPane from "@/components/journal/EntryListPane";
import EntryEditorPane from "@/components/journal/EntryEditorPane";
import JournalOverviewPane from "@/components/journal/JournalOverviewPane";
import AllEntriesOverviewPane from "@/components/journal/AllEntriesOverviewPane";
import EntryListItem, { EntryListData } from "@/components/journal/EntryListItem";
import { Input } from "@/components/ui/input";
import { useIsDesktop } from "@/hooks/use-desktop";
import {
  ensureDefaultJournal,
  getDefaultJournalId,
  Journal,
  pickDefaultJournalId,
} from "@/lib/journal/journals";
import { getNotesJournalId, isNotesJournal } from "@/lib/journal/notesJournal";
import { journalHandwritingHref } from "@/lib/journal/notepadIdentity";
import { useJournalVaultStore } from "@/stores/journalVaultStore";
import { scheduleEntryContextEnrichment } from "@/lib/journal/context";
import { insertJournalEntry } from "@/lib/journal/journalEntryDb";
import {
  deleteJournalEntry,
  setJournalEntryMirrorFlag,
  setJournalEntryPinned,
} from "@/lib/journal/entryActions";
import { toast } from "@/hooks/use-toast";
import { useJournalTitleBackfill } from "@/hooks/useJournalTitleBackfill";
import DayOneImportDialog from "@/components/journal/DayOneImportDialog";
import {
  journalDeskEntryHref,
  journalEntryHref,
  journalNewEntryEditHref,
} from "@/lib/journal/entryNavigation";
import { JOURNAL_PURPOSE } from "@/lib/journal/journalPurpose";
import { Button } from "@/components/ui/button";
import { JOURNAL_SECTION_HEADING_CLASS } from "@/lib/journal/journalListLayout";

interface Entry extends EntryListData {
  journal_id: string | null;
}

export default function JournalPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const params = useParams<{ journalId?: string; entryId?: string }>();
  const [searchParams] = useSearchParams();
  const journalId = params.journalId ?? null;
  const entryId = params.entryId ?? null;
  const isDesktop = useIsDesktop();
  const protectedCapture = useJournalVaultStore(s=>s.e2eEnabled || Boolean(journalId && s.e2eRequiredJournalIds.has(journalId)));
  const notesMode = searchParams.get("notes") === "1";

  // Desktop: 3-pane shell
  const [journals, setJournals] = useState<Journal[]>([]);
  const [notesJournalId, setNotesJournalId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [dayOneImportOpen, setDayOneImportOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const createNavGenRef = useRef(0);

  useEffect(() => {
    if (!user) return;
    ensureDefaultJournal(user.id).then(setJournals);
    getNotesJournalId(user.id).then(setNotesJournalId);
  }, [user?.id]);

  const refreshJournals = useCallback(async () => {
    if (!user) return;
    setJournals(await ensureDefaultJournal(user.id));
  }, [user?.id]);

  const createNew = async () => {
    if (!user || creating) return;
    const navGen = ++createNavGenRef.current;
    setCreating(true);
    try {
      const jid =
        journalId ?? pickDefaultJournalId(journals) ?? (await getDefaultJournalId(user.id));
      const now = new Date();
      const { data, error } = await insertJournalEntry(user.id, {
        journal_id: jid,
        title: null,
        body: "",
        tags: [],
        entry_at_ts: now.toISOString(),
        entry_at: now.toISOString().slice(0, 10),
        analyze_for_mirror: false,
      });
      if (error || !data) {
        toast({
          title: "Couldn't create entry",
          description: error?.message ?? "Please try again.",
          variant: "destructive",
        });
        return;
      }
      if (navGen !== createNavGenRef.current) return;
      setReloadKey((k) => k + 1);
      if (isDesktop) {
        if (jid) navigate(`/journal/j/${jid}/e/${data.id}`);
        else navigate(`/journal/e/${data.id}`);
      } else {
        navigate(journalNewEntryEditHref(data.id));
      }
      scheduleEntryContextEnrichment(user.id, data.id);
    } finally {
      if (navGen === createNavGenRef.current) setCreating(false);
    }
  };

  const selectEntry = useCallback(
    (id: string, entryKind?: string | null) => {
      createNavGenRef.current += 1;
      navigate(journalDeskEntryHref(id, journalId, entryKind));
    },
    [journalId, navigate],
  );

  const handleEditorChanged = useCallback((snapshot?: JournalSnapshot) => {
    if (snapshot) notifyJournalListEntrySaved(snapshot);
    else setReloadKey((k) => k + 1);
  }, []);

  if (loading) return null;
  if (!user) return <Navigate to="/auth" replace />;

  const activeJournal = journalId ? journals.find((j) => j.id === journalId) ?? null : null;
  const excludeJournalIds =
    !journalId && notesJournalId ? [notesJournalId] : undefined;

  if (isDesktop) {
    return (
      <>
      <div className="flex min-h-0 flex-1 flex-col">
      <JournalDeskLayout
        sidebar={
          <JournalsRail
            inDesk
            journals={journals}
            activeJournalId={journalId}
            onChange={() => {
              void refreshJournals();
              setReloadKey((k) => k + 1);
            }}
            onImportDayOne={() => setDayOneImportOpen(true)}
          />
        }
        list={
            <EntryListPane
              journalId={journalId}
              selectedId={entryId}
              reloadKey={reloadKey}
              excludeJournalIds={excludeJournalIds}
              headingLabel={activeJournal?.name ?? "All entries"}
              onSelect={selectEntry}
              onNew={createNew}
              onNewHandwritten={protectedCapture ? undefined : ()=>navigate(journalHandwritingHref(journalId))}
              onDeleted={() => {
                setReloadKey((k) => k + 1);
                navigate(journalId ? `/journal/j/${journalId}` : "/journal");
              }}
            />
        }
        editor={
          !entryId && !journalId ? (
            <AllEntriesOverviewPane
              journals={journals.filter((j) => !isNotesJournal(j))}
              notesJournalId={notesJournalId}
              reloadKey={reloadKey}
              onNew={createNew}
              onImportDayOne={() => setDayOneImportOpen(true)}
            />
          ) : activeJournal && !entryId ? (
            <JournalOverviewPane
              journal={activeJournal}
              reloadKey={reloadKey}
              onNew={createNew}
              onImportDayOne={() => setDayOneImportOpen(true)}
              onJournalChange={async () => {
                if (!user) return;
                const list = await ensureDefaultJournal(user.id);
                setJournals(list);
                setReloadKey((k) => k + 1);
              }}
            />
          ) : (
            <EntryEditorPane
              key={entryId ?? "none"}
              entryId={entryId}
              journals={journals}
              onChanged={handleEditorChanged}
              onClose={() =>
                journalId ? navigate(`/journal/j/${journalId}`) : navigate("/journal")
              }
              onNew={createNew}
              onDeleted={() => {
                setReloadKey((k) => k + 1);
                navigate(journalId ? `/journal/j/${journalId}` : "/journal");
              }}
            />
          )
        }
      />
      </div>
      <DayOneImportDialog
        open={dayOneImportOpen}
        onOpenChange={setDayOneImportOpen}
        journals={journals}
        defaultJournalId={journalId}
        onImported={(id) => {
          setReloadKey((k) => k + 1);
          if (id) navigate(`/journal/j/${id}`);
        }}
      />
      </>
    );
  }

  if (!isDesktop && entryId) {
    return <MobileEntryRedirect entryId={entryId} />;
  }

  return (
    <MobileJournalList
      journalId={journalId}
      notesJournalId={notesJournalId}
      notesMode={notesMode}
    />
  );
}

/** Resolve entry kind then open the correct mobile read/chat route. */
function MobileEntryRedirect({ entryId }: { entryId: string }) {
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("journal_entries")
        .select("entry_kind")
        .eq("id", entryId)
        .maybeSingle();
      if (cancelled) return;
      navigate(journalEntryHref(entryId, data?.entry_kind), { replace: true });
    })();
    return () => {
      cancelled = true;
    };
  }, [entryId, navigate]);

  return null;
}

/** Mobile list with swipe actions on each row. */
function MobileJournalList({
  journalId,
  notesJournalId,
  notesMode,
}: {
  journalId: string | null;
  notesJournalId: string | null;
  notesMode: boolean;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [q, setQ] = useState("");
  const { entries, setEntries, photoUrls, videoUrls, hasMore, loadError, mediaError, retryMedia, loading, loadingMore, load: loadEntries } = useJournalListController({
    userId: user?.id, journalId, excludeJournalIds: !journalId && notesJournalId ? [notesJournalId] : undefined, search: q,
  });
  const protectedCapture = useJournalVaultStore(s=>s.e2eEnabled || Boolean(journalId && s.e2eRequiredJournalIds.has(journalId)));
  const notesReturnTo = "/journal/notes";
  const composeHref = useCallback(
    (capture?: "video" | "dictate" | "handwritten") => {
      const next = new URLSearchParams({ fresh: "1" });
      if (journalId) next.set("journalId", journalId);
      if (notesMode) next.set("returnTo", notesReturnTo);
      if (capture) next.set("capture", capture);
      const search = next.toString();
      return `/journal/new${search ? `?${search}` : ""}`;
    },
    [journalId, notesMode],
  );

  const patchEntry = useCallback((id: string, patch: Partial<Entry>) => {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }, [setEntries]);

  const applySuggestedTitle = useCallback(
    (id: string, title: string) => patchEntry(id, { title }),
    [patchEntry],
  );
  useJournalTitleBackfill(entries, applySuggestedTitle);

  const handlePin = useCallback(
    async (id: string, pinned: boolean) => {
      if (!user) return;
      const next = !pinned;
      patchEntry(id, { pinned: next });
      const { error } = await setJournalEntryPinned(id, user.id, next);
      if (error) {
        patchEntry(id, { pinned });
        toast({ title: "Couldn't update pin", description: error.message, variant: "destructive" });
      }
    },
    [user, patchEntry],
  );

  const handleFlag = useCallback(
    async (id: string, flagged: boolean) => {
      if (!user) return;
      const next = !flagged;
      patchEntry(id, { analyze_for_mirror: next });
      const { error } = await setJournalEntryMirrorFlag(id, user.id, next);
      if (error) {
        patchEntry(id, { analyze_for_mirror: flagged });
        toast({ title: "Couldn't update flag", description: error.message, variant: "destructive" });
      }
    },
    [user, patchEntry],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      if (!user) return;
      if (!confirm("Delete this entry permanently?")) return;
      const { error } = await deleteJournalEntry(id, user.id);
      if (error) {
        toast({ title: "Couldn't delete entry", description: error.message, variant: "destructive" });
        return;
      }
      setEntries((prev) => prev.filter((e) => e.id !== id));
    },
    [user],
  );

  const filtered = entries;

  const pinned = filtered.filter((e) => e.pinned);
  const rest = filtered.filter((e) => !e.pinned);

  const grouped = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const e of rest) {
      const key = e.entry_at_ts.slice(0, 7); // YYYY-MM
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(e);
    }
    return [...map.entries()];
  }, [rest]);

  return (
    <JournalShell journalId={journalId} activeTab="list" totalCount={entries.length} subtitle={JOURNAL_PURPOSE}>
      <div className="grid grid-cols-2 gap-2 px-5 pt-3 sm:grid-cols-4">
        <button type="button" onClick={()=>navigate(protectedCapture ? composeHref("handwritten") : notesMode?"/journal/notes?capture=handwritten":journalHandwritingHref(journalId))}
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#fff9c4] px-2 text-sm font-semibold text-slate-800 shadow-sm">
          <PenLine className="h-5 w-5" aria-hidden/> Handwritten
        </button>
        <button
          type="button"
          onClick={() => navigate(composeHref("video"))}
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-2 text-sm font-semibold text-primary-foreground shadow-sm active:scale-[0.98]"
        >
          <Video className="h-5 w-5" aria-hidden /> Video
        </button>
        <button
          type="button"
          onClick={() => navigate(composeHref())}
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-card px-2 text-sm font-semibold active:bg-muted"
        >
          <PenLine className="h-5 w-5" aria-hidden /> Typed
        </button>
        <button
          type="button"
          onClick={() => navigate(composeHref("dictate"))}
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-card px-2 text-sm font-semibold active:bg-muted"
        >
          <Mic className="h-5 w-5" aria-hidden /> Dictate
        </button>
      </div>
      <div className="px-5 pt-3 pb-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-[15px] h-[15px] text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            className="pl-9 h-9 rounded-[10px] bg-muted/70 border-0 text-[15px] placeholder:text-muted-foreground/70 focus-visible:ring-0"
          />
        </div>
      </div>

      <JournalMediaRetry error={mediaError} retry={retryMedia} />
      {loadError && filtered.length === 0 && (
        <div className="text-center py-16 px-6">
          <p className="text-[15px] font-semibold">Couldn&apos;t load entries</p>
          <p className="text-sm text-muted-foreground mt-1 mb-3">{loadError}</p>
          <Button variant="outline" size="sm" onClick={() => void loadEntries(false)}>
            Try again
          </Button>
        </div>
      )}

      {loading && entries.length === 0 && !loadError && (
        <div className="text-center py-20 px-6 text-muted-foreground text-sm">Loading…</div>
      )}

      {!loading && filtered.length === 0 && !loadError && (
        <div className="text-center py-20 px-6">
          <p className="text-lg font-semibold tracking-tight">{q.trim() ? "No matching entries" : "No entries yet"}</p>
          <p className="text-[15px] text-muted-foreground mt-1 mb-4">
            Write your first entry or tap the compose button.
          </p>
          <Button
            onClick={() =>
              navigate(composeHref())
            }
          >
            Start journaling
          </Button>
        </div>
      )}

      {pinned.length > 0 && (
        <section className="mb-1">
          <h2 className={JOURNAL_SECTION_HEADING_CLASS}>
            Pinned
          </h2>
          <div className="divide-y divide-border/40">
            {pinned.map((e) => (
              <EntryListItem
                key={e.id}
                entry={{ ...e, photo_url: photoUrls[e.id], video_url: videoUrls[e.id] }}
                href={
                  notesMode
                    ? `/journal/${e.id}/edit?returnTo=${encodeURIComponent(notesReturnTo)}`
                    : undefined
                }
                onPin={() => handlePin(e.id, e.pinned)}
                onFlag={() => handleFlag(e.id, e.analyze_for_mirror)}
                onDelete={() => handleDelete(e.id)}
              />
            ))}
          </div>
        </section>
      )}

      {grouped.map(([month, list]) => (
        <section key={month}>
          <h2 className={JOURNAL_SECTION_HEADING_CLASS}>
            {formatMonth(month)}
          </h2>
          <div className="divide-y divide-border/40">
            {list.map((e) => (
              <EntryListItem
                key={e.id}
                entry={{ ...e, photo_url: photoUrls[e.id], video_url: videoUrls[e.id] }}
                href={
                  notesMode
                    ? `/journal/${e.id}/edit?returnTo=${encodeURIComponent(notesReturnTo)}`
                    : undefined
                }
                onPin={() => handlePin(e.id, e.pinned)}
                onFlag={() => handleFlag(e.id, e.analyze_for_mirror)}
                onDelete={() => handleDelete(e.id)}
              />
            ))}
          </div>
        </section>
      ))}

      {hasMore && !q.trim() && (
        <div className="px-5 py-6 text-center">
          <Button
            variant="outline"
            size="sm"
            disabled={loadingMore}
            onClick={() => void loadEntries(true)}
          >
            {loadingMore ? "Loading…" : "Load more entries"}
          </Button>
        </div>
      )}
    </JournalShell>
  );
}

function formatMonth(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
}
