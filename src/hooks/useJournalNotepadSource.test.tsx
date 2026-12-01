import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useJournalNotepadSource } from "./useJournalNotepadSource";

const h = vi.hoisted(() => ({ sign: vi.fn(), toast: vi.fn() }));
vi.mock("@/lib/journal/photos", () => ({ getSignedPhotoUrl: h.sign }));
vi.mock("@/hooks/use-toast", () => ({ toast: h.toast }));
beforeEach(() => { h.sign.mockReset().mockResolvedValue("fresh-signed-url"); h.toast.mockReset(); });

describe("notepad source selection", () => {
  it("opens the selected notebook and keeps its active source stable through autosave refreshes", async () => {
    const first = { id: "first", storage_path: "owner/entry/sketch-first.png", url: "first-url" };
    const second = { id: "second", storage_path: "owner/entry/sketch-second.png", url: "second-url" };
    const { result, rerender } = renderHook(({ sketches }) => useJournalNotepadSource(sketches), {
      initialProps: { sketches: [first, second] },
    });
    await act(async () => { expect(await result.current.chooseNotepadSource(second)).toBe(true); });
    expect(h.sign).toHaveBeenCalledWith(second.storage_path);
    const opened = result.current.notepadSource;
    expect(opened).toEqual({ ...second, url: expect.stringContaining("fresh-signed-url?") });
    const updated = { ...second, url: "second-url-after-autosave" };
    rerender({ sketches: [first, updated] });
    expect(result.current.notepadSource).toBe(opened);
    h.sign.mockResolvedValue("latest-signed-url");
    await act(async () => { await result.current.chooseNotepadSource(updated); });
    expect(result.current.notepadSource).toEqual({ ...updated, url: expect.stringContaining("latest-signed-url?") });
  });

  it("blocks opening an existing notebook as a blank document when its URL cannot be resolved", async () => {
    h.sign.mockResolvedValue(null);
    const { result } = renderHook(() => useJournalNotepadSource([{ id: "saved", storage_path: "owner/entry/sketch-saved.png" }]));
    await act(async () => { expect(await result.current.chooseNotepadSource()).toBe(false); });
    expect(result.current.notepadSource).toBeNull();
    expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Couldn't open notepad" }));
  });
});
