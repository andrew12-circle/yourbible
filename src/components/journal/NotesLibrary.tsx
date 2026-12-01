import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, BookOpen, FileText, Link2, Loader2, PenLine, Plus, RefreshCw, Search } from "lucide-react";
import SketchPad from "@/components/journal/SketchPad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useJournalVaultStore } from "@/stores/journalVaultStore";
import { journalEncryptionRequired } from "@/lib/journal/journalEntryDb";
import { getDefaultJournalId, type Journal } from "@/lib/journal/journals";
import { clearSketchDraft } from "@/lib/journal/sketchDraft";
import { loadPendingJournalSketch } from "@/lib/journal/pendingJournalSketch";
import { createNotepadCapture, forgetCapture, mergeLibraryItems, recallCapture, rememberCapture,
  type Capture, type NotesLibraryItem } from "@/lib/journal/notepadIdentity";
import { linkLibraryNotepad, listNotepadRecovery, loadNotepadLibraryPage, NOTEPAD_PAGE_SIZE,
  openLibraryNotepad, saveLibraryNotepad, type RecoveryItem } from "@/lib/journal/notepadLibrary";

type Filter = "All" | "Handwritten" | "Typed" | "Linked";
const FILTERS: Filter[] = ["All", "Handwritten", "Typed", "Linked"];
type Props = { userId: string; notesId: string; journals: Journal[]; onNewTyped: () => void; onOpenTyped: (id: string) => void; creatingTyped: boolean };

export default function NotesLibrary({ userId, notesId, journals, onNewTyped, onOpenTyped, creatingTyped }: Props) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const attachTo = params.get("attachTo");
  const protectedState = useJournalVaultStore(s => s.e2eEnabled || s.locking);
  const [items, setItems] = useState<NotesLibraryItem[]>([]);
  const [filter, setFilter] = useState<Filter>(attachTo ? "Handwritten" : "All");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState("");
  const [recoverable, setRecoverable] = useState<RecoveryItem[]>([]);
  const [capture, setCapture] = useState<Capture | null>(null);
  const [opening, setOpening] = useState(false);
  const [protectedNotes, setProtectedNotes] = useState(false);
  const [linking, setLinking] = useState(false);
  const request = useRef<AbortController | null>(null);
  const openedParam = useRef("");
  const objectUrl = useRef<string | null>(null);
  const activeRef = useRef(true);
  const releaseUrl = useCallback(() => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);
  useEffect(() => {
    activeRef.current = true;
    return () => { activeRef.current = false; request.current?.abort(); releaseUrl(); };
  }, [releaseUrl]);

  const refresh = useCallback(async (nextOffset = 0) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true); setError("");
    try {
      const result = await loadNotepadLibraryPage(userId, notesId, journals, nextOffset, controller.signal);
      if (controller.signal.aborted || !activeRef.current) return;
      setItems(old => mergeLibraryItems(nextOffset ? old : [], result.items));
      setMore(result.hasMore); setOffset(nextOffset + NOTEPAD_PAGE_SIZE);
      setProtectedNotes(result.protectedNotes);
      // Recovery is independent of the cloud catalog.
      const recovery = await listNotepadRecovery(userId);
      if (!controller.signal.aborted && activeRef.current) setRecoverable(recovery);
    } catch (e) {
      if (!controller.signal.aborted && activeRef.current) {
        setError(e instanceof Error ? e.message : String(e));
        try {
          const recovery = await listNotepadRecovery(userId);
          if (!controller.signal.aborted && activeRef.current) setRecoverable(recovery);
        } catch { /* do not bypass account or privacy checks */ }
      }
    } finally { if (!controller.signal.aborted && activeRef.current) setLoading(false); }
  }, [userId, notesId, journals]);
  useEffect(() => { void refresh(); return () => request.current?.abort(); }, [refresh, protectedState]);
  useEffect(() => {
    const onChange = () => { if (!capture) void refresh(); };
    window.addEventListener("yourbible:journal-attachments-recovered", onChange);
    window.addEventListener("yourbible:journal-entry-deleted", onChange);
    window.addEventListener("focus", onChange);
    return () => {
      window.removeEventListener("yourbible:journal-attachments-recovered", onChange);
      window.removeEventListener("yourbible:journal-entry-deleted", onChange);
      window.removeEventListener("focus", onChange);
    };
  }, [capture, refresh]);

  const openNew = useCallback(async (destination?: string | null) => {
    if (protectedState) { toast({ title: "Open protected handwriting from its journal", variant: "destructive" }); return; }
    setOpening(true);
    try {
      const jid = destination ?? notesId;
      if (await journalEncryptionRequired(userId, jid)) throw new Error("Open this protected notebook from its original journal.");
      const c = createNotepadCapture(userId, jid);
      rememberCapture(userId, c);
      if (activeRef.current) setCapture(c);
    } catch (e) { toast({ title: "Couldn't open notepad", description: String(e), variant: "destructive" }); }
    finally { if (activeRef.current) setOpening(false); }
  }, [protectedState, notesId, userId]);
  const openExisting = useCallback(async (id: string) => {
    setOpening(true);
    try { const c = await openLibraryNotepad(userId, id); if (activeRef.current) setCapture(c); }
    catch (e) { toast({ title: "Couldn't open notepad", description: String(e), variant: "destructive" }); }
    finally { if (activeRef.current) setOpening(false); }
  }, [userId]);

  useEffect(() => {
    const id = params.get("notepad"), quick = params.get("capture") === "handwritten";
    const signature = id ? "note:" + id : quick ? "new:" + params.toString() : "";
    if (!signature || openedParam.current === signature || protectedState) return;
    openedParam.current = signature;
    const run = async () => {
      if (id) { await openExisting(id); return; }
      let jid = params.get("journalId");
      if (params.get("destination") === "journal" && !jid) jid = await getDefaultJournalId(userId);
      if (params.get("destination") === "journal" && !jid) throw new Error("Choose a journal to start writing.");
      await openNew(jid);
    };
    void run().catch(e => toast({ title: "Couldn't start handwriting", description: String(e), variant: "destructive" }));
  }, [params, protectedState, openExisting, openNew, userId]);

  const recover = async (item: RecoveryItem) => {
    if (protectedState) return;
    const remembered = recallCapture(userId, item.key);
    if (!window.confirm(remembered
      ? "Resume this unfinished capture in its original notebook?"
      : "Recover this older device copy as a new note in Notes? Only continue if you know it is not from a protected journal. The existing cloud document will not be replaced.")) return;
    setOpening(true);
    try {
      let c = remembered ?? { ...createNotepadCapture(userId, notesId), draftKey: item.key };
      if (await journalEncryptionRequired(userId, c.journalId)) throw new Error("Recover this protected note from its original journal.");
      releaseUrl();
      const file = await loadPendingJournalSketch(item.key);
      if (file) { objectUrl.current = URL.createObjectURL(file); c = { ...c, backgroundUrl: objectUrl.current }; }
      if (activeRef.current) setCapture(c);
    } catch (e) { toast({ title: "Recovery needs attention", description: String(e), variant: "destructive" }); }
    finally { if (activeRef.current) setOpening(false); }
  };
  const closeCapture = () => {
    if (capture?.newEntry) forgetCapture(userId, capture.draftKey);
    setCapture(null); releaseUrl();
    if (params.get("destination") === "journal" && params.get("capture") === "handwritten") {
      const jid = params.get("journalId");
      navigate(jid ? "/journal/j/" + encodeURIComponent(jid) : "/journal"); return;
    }
    const next = new URLSearchParams(params);
    next.delete("capture"); next.delete("notepad"); next.delete("destination"); next.delete("journalId");
    setParams(next, { replace: true }); openedParam.current = ""; void refresh();
  };
  const save = async (file: File) => {
    if (!capture) throw new Error("Reopen the notepad before saving.");
    await saveLibraryNotepad(userId, capture, file);
  };
  const attach = async (id: string) => {
    if (!attachTo || linking) return;
    setLinking(true);
    try {
      await linkLibraryNotepad(userId, id, attachTo);
      toast({ title: "Notepad linked", description: "Edits open the same saved notepad." });
      navigate("/journal/" + encodeURIComponent(attachTo));
    } catch (e) { toast({ title: "Couldn't link notepad", description: String(e), variant: "destructive" }); }
    finally { setLinking(false); }
  };
  const visible = useMemo(() => protectedState ? [] : items.filter(n => {
    if (attachTo && n.kind !== "handwritten") return false;
    if ((filter === "Handwritten" && n.kind !== "handwritten") || (filter === "Typed" && n.kind !== "typed") ||
      (filter === "Linked" && (n.kind !== "handwritten" || !n.linked))) return false;
    const hay = n.kind === "handwritten" ? n.title + " " + n.source : n.title + " " + n.body;
    return !search.trim() || hay.toLowerCase().includes(search.trim().toLowerCase());
  }), [items, filter, search, attachTo, protectedState]);

  return <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
    <div className="border-b px-4 py-5 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button type="button" onClick={() => navigate(attachTo ? "/journal/" + attachTo : "/journal")}
            className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3.5 w-3.5"/> Journal</button>
          <h1 className="text-3xl font-semibold tracking-tight">{attachTo ? "Attach a notepad" : "Notes"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{attachTo ? "Choose a handwritten document. No duplicate file will be created." : "Your handwritten and typed notes, wherever you started them."}</p>
        </div>
        {!attachTo ? <div className="flex flex-wrap gap-2">
          <Button disabled={opening || protectedState} onClick={() => void openNew()}><PenLine className="mr-2 h-4 w-4"/> New notepad</Button>
          <Button variant="outline" disabled={creatingTyped} onClick={onNewTyped}><Plus className="mr-1 h-4 w-4"/> Typed note</Button>
        </div> : null}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!attachTo && FILTERS.map(f => <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f}
          className={cn("rounded-full px-3 py-1.5 text-xs font-medium", filter === f ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:text-foreground")}>{f}</button>)}
        <div className="relative ml-auto min-w-[150px] flex-1 sm:max-w-64"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search loaded notes" className="pl-9"/></div>
        <Button variant="ghost" size="icon" aria-label="Refresh notes" onClick={() => void refresh()}><RefreshCw className={cn("h-4 w-4", loading && "animate-spin")}/></Button>
      </div>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-8">
      {protectedNotes || protectedState ? <p className="mb-4 rounded-xl border p-3 text-sm text-muted-foreground">Protected handwriting remains in its original journal. This library does not bypass journal encryption.</p> : null}
      {recoverable.length > 0 && !attachTo && !protectedState ? <div className="mb-6 rounded-2xl border border-amber-300/60 bg-amber-50/70 p-4 text-slate-900">
        <h2 className="font-semibold">Recover handwriting on this device</h2>
        <p className="mt-1 text-xs text-slate-600">Unfinished captures stay separate. They never open automatically in a new note.</p>
        {recoverable.map(r => <button key={r.key} type="button" disabled={opening} onClick={() => void recover(r)}
          className="mt-2 flex w-full items-center justify-between rounded-lg border bg-white px-3 py-2 text-left text-sm">
          <span>{r.date.startsWith("1970") ? "Older local draft" : new Date(r.date).toLocaleString()} {r.pageCount ? " · " + r.pageCount + " page(s)" : ""}</span><span className="text-blue-600">Recover</span></button>)}
      </div> : null}
      {error ? <div role="alert" className="mb-3 rounded-xl border p-3 text-sm">{error}<Button className="ml-2" variant="outline" size="sm" onClick={() => void refresh()}>Retry</Button></div> : null}
      {opening ? <p className="mb-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin"/> Opening notepad…</p> : null}
      {!visible.length && !loading && !error ? <div className="py-16 text-center"><BookOpen className="mx-auto h-8 w-8 text-muted-foreground"/><p className="mt-4 font-medium">No matching notes</p><p className="mt-1 text-sm text-muted-foreground">Start a fresh handwritten note or change the filter.</p></div> : null}
      <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {visible.map(n => <article key={n.kind + ":" + n.id} className="min-w-0">
          <button type="button" className="block w-full text-left" disabled={opening || linking}
            onClick={() => n.kind === "handwritten" ? attachTo ? void attach(n.id) : void openExisting(n.id) : onOpenTyped(n.entryId)}>
            <div className={cn("aspect-[4/5] overflow-hidden rounded-xl border shadow-sm", n.kind === "handwritten" ? "bg-[#fff9c4]" : "bg-card")}>
              {n.kind === "handwritten" ? n.url ? <img src={n.url} alt="Handwritten notepad" loading="lazy" className="h-full w-full object-contain object-top"/> :
                <div className="grid h-full place-items-center"><PenLine className="h-7 w-7 text-amber-700"/></div> :
                <div className="p-4 text-xs leading-relaxed text-muted-foreground"><FileText className="mb-3 h-4 w-4"/><p className="line-clamp-[12] whitespace-pre-wrap">{n.body || "Empty note"}</p></div>}
            </div>
            <h3 className="mt-2 truncate text-sm font-semibold">{n.title}</h3>
            <p className="text-xs text-muted-foreground">{new Date(n.date).toLocaleDateString()}</p>
            <p className="mt-1 flex items-center gap-1 truncate text-xs text-muted-foreground">{n.kind === "handwritten" ? (n.linked ? <Link2 className="h-3 w-3 shrink-0"/> : <PenLine className="h-3 w-3 shrink-0"/>) : <FileText className="h-3 w-3 shrink-0"/>}{n.kind === "handwritten" ? n.source : "Typed note"}</p>
          </button>
          {n.kind === "handwritten" && !attachTo && n.journalId !== notesId ? <button type="button" className="mt-1 text-xs text-primary hover:underline" onClick={() => navigate("/journal/" + n.entryId)}>Open source entry</button> : null}
        </article>)}
      </div>
      {loading ? <div className="flex justify-center p-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground"/></div> : null}
      {more && !loading ? <div className="pt-6 text-center"><Button variant="outline" onClick={() => void refresh(offset)}>Load more notes</Button></div> : null}
    </div>
    {capture && !protectedState ? <SketchPad key={capture.draftKey} open draftKey={capture.draftKey} clearDraftOnSave
      backgroundImageUrl={capture.backgroundUrl} onAutosave={save} onSave={async file => { await save(file); clearSketchDraft(capture.draftKey); }}
      onUnsavedExit={save} onClose={closeCapture} filename={capture.storagePath.split("/").at(-1)?.replace(/\.png$/, "")}
      defaultTool="fineline" defaultColor="#000000" defaultSize={4} defaultToolbarCollapsed toolbarPlacement="bottom"/> : null}
  </section>;
}
