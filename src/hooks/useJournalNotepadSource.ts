import { useCallback, useEffect, useRef, useState } from "react";
import type { JournalSketchPhoto } from "@/components/journal/JournalSketchInline";
import { getSignedPhotoUrl } from "@/lib/journal/photos";
import { refreshedSketchPreviewUrl } from "@/lib/journal/sketchAsset";
import { toast } from "@/hooks/use-toast";

/** Freeze the opened document while autosaves refresh its preview in the entry. */
export function useJournalNotepadSource(sketches: JournalSketchPhoto[], pendingFile?: File) {
  const [notepadSource, setNotepadSource] = useState<JournalSketchPhoto | null>(null);
  const objectUrl = useRef<string | null>(null);
  const selection = useRef(0);

  useEffect(() => () => {
    selection.current += 1;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);

  const chooseNotepadSource = useCallback(async (sketch?: JournalSketchPhoto): Promise<boolean> => {
    const generation = ++selection.current;
    const saved = sketch ?? sketches[0];
    try {
      // Resolve the saved file on each open. A missing/expired preview must never
      // be mistaken for a new blank notepad and overwrite the stored pages.
      const url = saved?.storage_path ? await getSignedPhotoUrl(saved.storage_path) : saved?.url;
      if (generation !== selection.current) return false;
      if (saved && !url) throw new Error("The saved notepad could not be loaded. Try opening it again.");
      if (objectUrl.current) {
        URL.revokeObjectURL(objectUrl.current);
        objectUrl.current = null;
      }
      if (saved) {
        setNotepadSource({ ...saved, url: saved.storage_path ? refreshedSketchPreviewUrl(url) : url });
      } else if (pendingFile) {
        objectUrl.current = URL.createObjectURL(pendingFile);
        setNotepadSource({ id: "pending", storage_path: "", url: objectUrl.current });
      } else {
        setNotepadSource(null);
      }
      return true;
    } catch (error) {
      if (generation === selection.current) toast({ title: "Couldn't open notepad", description: error instanceof Error ? error.message : "Try opening it again.", variant: "destructive" });
      return false;
    }
  }, [pendingFile, sketches]);

  /** A deliberate new capture must never reuse the first saved document. */
  const chooseNewNotepad = useCallback((userId?: string, entryId?: string) => {
    selection.current += 1;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    const id = crypto.randomUUID();
    setNotepadSource({ id, storage_path: userId && entryId ? `${userId}/${entryId}/sketch-${id}.png` : "" });
  }, []);

  return { notepadSource, chooseNotepadSource, chooseNewNotepad };
}
