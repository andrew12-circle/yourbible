import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { recognizeNotepads } from "@/lib/journal/notepadRecognition";
import { requireJournalCloudAi } from "@/lib/journal/journalAiAccess";
import { openJournalDocument, synchronizeJournalEditors, patchJournalDocument, flushJournalDocument } from "@/lib/journal/journalDocuments";

export default function NotepadRecognitionAction({ userId, entryId, storagePaths, onInserted }: {
  userId: string; entryId: string; storagePaths: string[]; onInserted: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [saving, setSaving] = useState(false);
  const [text, setText] = useState(""), [status, setStatus] = useState(""), [error, setError] = useState("");
  const run = useRef<AbortController | null>(null);
  const inserted = useRef(false);
  useEffect(() => () => run.current?.abort(), []);
  async function read() {
    run.current?.abort();
    const controller = new AbortController(); run.current = controller;
    setOpen(true); setBusy(true); setText(""); setError(""); inserted.current = false;
    setStatus("Preparing saved pages…");
    try {
      const result = await recognizeNotepads(userId, entryId, storagePaths, setStatus, controller.signal);
      if (!controller.signal.aborted) {
        setText(result.text);
        setStatus(result.attempted + " pages read" + (result.unreadable ? "; " + result.unreadable + " unreadable" : "") + ". Review before adding.");
      }
    } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e)); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  async function add() {
    if (!text.trim() || saving) return;
    setSaving(true); setError("");
    try {
      await requireJournalCloudAi(entryId, userId);
      const queue = await openJournalDocument(userId, entryId);
      synchronizeJournalEditors(userId, entryId);
      if (!inserted.current) {
        const before = String(queue.current().values.body ?? "");
        patchJournalDocument(userId, entryId, { body: [before.trimEnd(), text.trim()].filter(Boolean).join("\n\n") });
        inserted.current = true;
      }
      const result = await flushJournalDocument(userId, entryId);
      if (!result.ok) throw result.error;
      setOpen(false); await onInserted();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setSaving(false); }
  }
  return <>
    <Button type="button" size="sm" variant="outline" className="mb-4" onClick={() => { setOpen(true); setStatus("Read the latest saved pages using AI. Nothing is added until you approve."); }}>Transcribe handwriting</Button>
    <Dialog open={open} onOpenChange={next => { if (saving) return; setOpen(next); if (!next) { run.current?.abort(); setBusy(false); } }}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Review handwriting transcription</DialogTitle><DialogDescription>AI may misread words. Your original handwritten pages and title stay unchanged.</DialogDescription></DialogHeader>
        <p className="text-sm text-muted-foreground" role="status">{status}</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Textarea aria-label="Recognized handwriting" value={text} disabled={busy || saving || inserted.current} onChange={e => setText(e.target.value)} rows={8} placeholder="Recognized text will appear here."/>
        <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy || saving || inserted.current} onClick={() => void read()}>{busy ? "Reading…" : "Read all pages"}</Button><Button disabled={!text.trim() || busy || saving} onClick={() => void add()}>{saving ? "Saving…" : inserted.current ? "Retry save" : "Add text to journal"}</Button></div>
      </DialogContent>
    </Dialog>
  </>;
}
