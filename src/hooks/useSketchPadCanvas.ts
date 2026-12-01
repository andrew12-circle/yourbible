import { useCallback, useEffect, useRef } from "react";

const AUTOSAVE_MS = 1800;
const DRAFT_SAVE_MS = 400;

type PersistenceScope = {
  key: string | undefined;
  revision: number;
  savedRevision: number;
};

type AutosaveOutcome = { status: "saved" | "idle" } | { status: "failed"; error: unknown };

export function useSketchPadPersistence(opts: {
  draftKey?: string;
  filename?: string;
  onAutosave?: (file: File) => void | Promise<void>;
  /** Acknowledge only the current revision, after it reached the saved entry. */
  onAutosaveComplete?: () => void;
  exportPng: () => Promise<File | null>;
  persistDraft: () => void;
  hasStrokes: () => boolean;
}) {
  const latestRef = useRef(opts);
  latestRef.current = opts;
  const scopeKey = opts.draftKey ?? opts.filename;
  const scopeRef = useRef<PersistenceScope>({ key: scopeKey, revision: 0, savedRevision: 0 });
  if (scopeRef.current.key !== scopeKey) {
    scopeRef.current = { key: scopeKey, revision: 0, savedRevision: 0 };
  }
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef<Promise<AutosaveOutcome> | null>(null);
  const mountedRef = useRef(true);

  const clearTimers = useCallback(() => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
  }, []);

  // Clear abandoned debounces on both entry changes and unmount. An upload
  // already underway may finish; callers can await it through flushAutosave.
  useEffect(() => clearTimers, [clearTimers, scopeKey]);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const startAutosave = useCallback((): Promise<AutosaveOutcome> => {
    // Reserve the queue before invoking the async exporter. Two flushes during
    // canvas.toBlob must not start uploads that could arrive out of order.
    const work = Promise.resolve().then(async (): Promise<AutosaveOutcome> => {
      while (true) {
        const scope = scopeRef.current;
        const snapshot = latestRef.current;
        if (scope.revision <= scope.savedRevision) return { status: "saved" };
        if (!snapshot.onAutosave || !snapshot.hasStrokes()) return { status: "idle" };
        const revision = scope.revision;
        try {
          const file = await snapshot.exportPng();
          if (!file) throw new Error("The notepad image could not be prepared. Please try saving it again.");
          // Match the snapshot's upload callback to its file even if the user
          // opens another entry while the PNG is being encoded.
          await snapshot.onAutosave(file);
          scope.savedRevision = revision;
          if (scope === scopeRef.current && scope.revision === revision && mountedRef.current) {
            const onComplete = latestRef.current.onAutosaveComplete;
            if (onComplete) {
              // Do not let the debounce write an already acknowledged local
              // draft back after the caller removes its recovery copy.
              if (draftTimerRef.current) {
                clearTimeout(draftTimerRef.current);
                draftTimerRef.current = null;
              }
              try {
                onComplete();
              } catch (ackError) {
                console.warn("sketch save acknowledgement failed", ackError);
              }
            }
          }
        } catch (err) {
          if (scope === scopeRef.current) {
            try {
              latestRef.current.persistDraft();
            } catch (draftError) {
              console.warn("sketch draft save failed", draftError);
            }
          }
          console.warn("sketch autosave failed", err);
          return { status: "failed", error: err };
        }
        // A stroke, erase, or page change during upload requests another fresh
        // notebook snapshot. Never drop that revision merely because we were busy.
      }
    });
    const tracked = work.finally(() => {
      if (inFlightRef.current === tracked) inFlightRef.current = null;
    });
    inFlightRef.current = tracked;
    return tracked;
  }, []);

  const flushAutosave = useCallback(async (options?: { throwOnError?: boolean }): Promise<void> => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    while (true) {
      let work = inFlightRef.current;
      if (!work) {
        const scope = scopeRef.current;
        const latest = latestRef.current;
        // Merely opening a saved notepad is not a change and should not upload it.
        if (scope.revision <= scope.savedRevision || !latest.onAutosave || !latest.hasStrokes()) return;
        work = startAutosave();
      }
      const outcome = await work;
      if (outcome.status === "failed" && options?.throwOnError) {
        throw outcome.error instanceof Error
          ? outcome.error
          : new Error("This notepad could not be saved. Please try again.");
      }
      if (outcome.status !== "saved") return;
      // Recheck after the shared promise settles, including changes requested
      // between its final revision check and this caller resuming.
      const scope = scopeRef.current;
      if (scope.revision <= scope.savedRevision) return;
    }
  }, [startAutosave]);

  const queueAutosave = useCallback(() => {
    if (!latestRef.current.onAutosave) return;
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    const scope = scopeRef.current;
    autosaveTimerRef.current = setTimeout(() => {
      autosaveTimerRef.current = null;
      if (scope !== scopeRef.current) return;
      void flushAutosave();
    }, AUTOSAVE_MS);
  }, [flushAutosave]);

  const queueDraftSave = useCallback(() => {
    if (!latestRef.current.draftKey) return;
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    const scope = scopeRef.current;
    draftTimerRef.current = setTimeout(() => {
      draftTimerRef.current = null;
      if (scope !== scopeRef.current) return;
      try {
        latestRef.current.persistDraft();
      } catch (err) {
        console.warn("sketch draft save failed", err);
      }
    }, DRAFT_SAVE_MS);
  }, []);

  const notifyStrokeChange = useCallback(() => {
    scopeRef.current.revision += 1;
    queueDraftSave();
    queueAutosave();
  }, [queueAutosave, queueDraftSave]);

  return {
    notifyStrokeChange,
    flushAutosave,
    clearTimers,
    draftTimerRef,
  };
}

export { AUTOSAVE_MS, DRAFT_SAVE_MS };
