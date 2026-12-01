import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTOSAVE_MS, DRAFT_SAVE_MS, useSketchPadPersistence } from "./useSketchPadCanvas";

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const file = (name: string) => new File([name], `${name}.png`, { type: "image/png" });
const options = () => ({
  draftKey: "entry-one",
  exportPng: vi.fn(async () => file("current")),
  onAutosave: vi.fn(async (_file: File) => {}),
  persistDraft: vi.fn(),
  hasStrokes: vi.fn(() => true),
});

async function microtasks() {
  await act(async () => { await Promise.resolve(); });
}

describe("useSketchPadPersistence", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("does not export or upload a saved notepad that was only opened", async () => {
    const opts = options();
    const { result } = renderHook(() => useSketchPadPersistence(opts));
    await act(async () => { await result.current.flushAutosave(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_MS * 2); });
    expect(opts.exportPng).not.toHaveBeenCalled();
    expect(opts.onAutosave).not.toHaveBeenCalled();
  });

  it("debounces local recovery separately and exports the latest notebook revision", async () => {
    const opts = options();
    let revision = "first";
    opts.exportPng.mockImplementation(async () => file(revision));
    const { result } = renderHook(() => useSketchPadPersistence(opts));

    act(() => result.current.notifyStrokeChange());
    await act(async () => { await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS); });
    expect(opts.persistDraft).toHaveBeenCalledTimes(1);
    expect(opts.exportPng).not.toHaveBeenCalled();

    revision = "with-second-page";
    act(() => result.current.notifyStrokeChange());
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_MS); });
    expect(opts.onAutosave).toHaveBeenCalledTimes(1);
    expect(opts.onAutosave.mock.calls[0][0].name).toBe("with-second-page.png");
  });

  it("serializes encoding and upload, drains newer strokes, and makes all flushes wait", async () => {
    const firstExport = deferred<File>();
    const firstUpload = deferred<void>();
    const lastUpload = deferred<void>();
    const opts = options();
    opts.exportPng.mockImplementationOnce(() => firstExport.promise).mockResolvedValue(file("latest-pages"));
    opts.onAutosave.mockImplementationOnce(() => firstUpload.promise).mockImplementationOnce(() => lastUpload.promise);
    const { result } = renderHook(() => useSketchPadPersistence(opts));
    let firstFinished = false;
    let secondFinished = false;

    act(() => result.current.notifyStrokeChange());
    const firstFlush = result.current.flushAutosave().then(() => { firstFinished = true; });
    const secondFlush = result.current.flushAutosave().then(() => { secondFinished = true; });
    await microtasks();
    expect(opts.exportPng).toHaveBeenCalledTimes(1);
    expect(opts.onAutosave).not.toHaveBeenCalled();

    act(() => result.current.notifyStrokeChange());
    firstExport.resolve(file("first-page"));
    await microtasks();
    expect(opts.onAutosave).toHaveBeenCalledTimes(1);
    expect(opts.exportPng).toHaveBeenCalledTimes(1);
    expect(firstFinished || secondFinished).toBe(false);

    act(() => result.current.notifyStrokeChange());
    firstUpload.resolve();
    await microtasks();
    expect(opts.exportPng).toHaveBeenCalledTimes(2);
    expect(opts.onAutosave.mock.calls.map(([saved]) => saved.name)).toEqual(["first-page.png", "latest-pages.png"]);
    expect(firstFinished || secondFinished).toBe(false);

    lastUpload.resolve();
    await act(async () => { await Promise.all([firstFlush, secondFlush]); });
    expect(firstFinished && secondFinished).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_MS); });
    expect(opts.onAutosave).toHaveBeenCalledTimes(2);
  });

  it("uses current callbacks after a rerender while a debounce is pending", async () => {
    const original = options();
    const latest = options();
    latest.exportPng.mockResolvedValue(file("newest"));
    const { result, rerender } = renderHook((opts) => useSketchPadPersistence(opts), { initialProps: original });
    act(() => result.current.notifyStrokeChange());
    rerender(latest);
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_MS); });
    expect(original.exportPng).not.toHaveBeenCalled();
    expect(original.onAutosave).not.toHaveBeenCalled();
    expect(latest.persistDraft).toHaveBeenCalledTimes(1);
    expect(latest.onAutosave.mock.calls[0][0].name).toBe("newest.png");
  });

  it("saves the empty notebook snapshot when a clear or undo is reported as dirty", async () => {
    const opts = options();
    opts.exportPng.mockResolvedValue(file("blank-notepad"));
    const { result } = renderHook(() => useSketchPadPersistence(opts));
    act(() => result.current.notifyStrokeChange());
    await act(async () => { await result.current.flushAutosave(); });
    expect(opts.onAutosave.mock.calls[0][0].name).toBe("blank-notepad.png");
  });

  it("preserves the draft on a failed save and does not loop until a new request", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const opts = options();
    opts.onAutosave.mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useSketchPadPersistence(opts));
    act(() => result.current.notifyStrokeChange());
    await act(async () => { await result.current.flushAutosave(); });
    expect(opts.persistDraft).toHaveBeenCalledTimes(1);
    expect(opts.onAutosave).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_MS * 3); });
    expect(opts.onAutosave).toHaveBeenCalledTimes(1);
    await act(async () => { await result.current.flushAutosave(); });
    expect(opts.onAutosave).toHaveBeenCalledTimes(2);
  });

  it("handles an export failure or unavailable image without retrying forever", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const opts = options();
    opts.exportPng.mockRejectedValueOnce(new Error("encoding failed"));
    const { result } = renderHook(() => useSketchPadPersistence(opts));
    act(() => result.current.notifyStrokeChange());
    await act(async () => { await result.current.flushAutosave(); });
    expect(opts.persistDraft).toHaveBeenCalledTimes(1);
    expect(opts.onAutosave).not.toHaveBeenCalled();

    const empty = renderHook(() => useSketchPadPersistence({ ...options(), exportPng: async () => null }));
    act(() => empty.result.current.notifyStrokeChange());
    await act(async () => { await empty.result.current.flushAutosave(); });
  });

  it("rejects an explicit strict flush while a shared background flush stays soft and preserves recovery", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const upload = deferred<void>();
    const opts = options();
    opts.onAutosave.mockImplementation(() => upload.promise);
    const { result } = renderHook(() => useSketchPadPersistence(opts));
    act(() => result.current.notifyStrokeChange());
    const background = result.current.flushAutosave();
    const strict = expect(result.current.flushAutosave({ throwOnError: true })).rejects.toThrow("connection lost");
    await microtasks();
    upload.reject(new Error("connection lost"));
    await act(async () => { await Promise.all([background, strict]); });
    expect(opts.onAutosave).toHaveBeenCalledTimes(1);
    expect(opts.persistDraft).toHaveBeenCalledTimes(1);
  });

  it("acknowledges only the latest successful revision and cancels its pending draft rewrite", async () => {
    const firstUpload = deferred<void>();
    const latestUpload = deferred<void>();
    const opts = options();
    opts.onAutosave.mockImplementationOnce(() => firstUpload.promise).mockImplementationOnce(() => latestUpload.promise);
    const onAutosaveComplete = vi.fn();
    const { result } = renderHook(() => useSketchPadPersistence({ ...opts, onAutosaveComplete }));
    act(() => result.current.notifyStrokeChange());
    const flush = result.current.flushAutosave();
    await microtasks();
    act(() => result.current.notifyStrokeChange());
    firstUpload.resolve();
    await microtasks();
    expect(onAutosaveComplete).not.toHaveBeenCalled();
    latestUpload.resolve();
    await act(async () => { await flush; });
    expect(onAutosaveComplete).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS); });
    expect(opts.persistDraft).not.toHaveBeenCalled();
  });

  it("does not acknowledge a save after unmount", async () => {
    const upload = deferred<void>();
    const opts = options();
    opts.onAutosave.mockImplementation(() => upload.promise);
    const onAutosaveComplete = vi.fn();
    const { result, unmount } = renderHook(() => useSketchPadPersistence({ ...opts, onAutosaveComplete }));
    act(() => result.current.notifyStrokeChange());
    const flush = result.current.flushAutosave();
    await microtasks();
    unmount();
    upload.resolve();
    await act(async () => { await flush; });
    expect(onAutosaveComplete).not.toHaveBeenCalled();
  });

  it("clears pending timers when closed and never saves a different entry from an old debounce", async () => {
    const original = options();
    const { result, rerender, unmount } = renderHook((opts) => useSketchPadPersistence(opts), { initialProps: original });
    act(() => result.current.notifyStrokeChange());
    const next = { ...options(), draftKey: "entry-two" };
    rerender(next);
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_MS * 2); });
    expect(original.onAutosave).not.toHaveBeenCalled();
    expect(next.onAutosave).not.toHaveBeenCalled();

    act(() => result.current.notifyStrokeChange());
    unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(AUTOSAVE_MS * 2); });
    expect(next.exportPng).not.toHaveBeenCalled();
    expect(next.persistDraft).not.toHaveBeenCalled();
  });

  it("finishes an in-flight file with its original destination before saving the newly opened entry", async () => {
    const oldExport = deferred<File>();
    const original = options();
    original.exportPng.mockImplementation(() => oldExport.promise);
    const { result, rerender } = renderHook((opts) => useSketchPadPersistence(opts), { initialProps: original });
    act(() => result.current.notifyStrokeChange());
    const flush = result.current.flushAutosave();
    await microtasks();

    const next = { ...options(), draftKey: "entry-two" };
    next.exportPng.mockResolvedValue(file("new-entry"));
    rerender(next);
    act(() => result.current.notifyStrokeChange());
    oldExport.resolve(file("old-entry"));
    await act(async () => { await flush; });
    expect(original.onAutosave.mock.calls[0][0].name).toBe("old-entry.png");
    expect(next.onAutosave.mock.calls[0][0].name).toBe("new-entry.png");
  });
});
