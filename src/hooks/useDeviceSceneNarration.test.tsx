// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { splitSceneSpeech, useDeviceSceneNarration } from "./useDeviceSceneNarration";

afterEach(() => vi.unstubAllGlobals());
describe("device scene narration", () => {
  it("splits a long story without dropping words", () => {
    const story = Array.from({ length: 100 }, (_, i) => "word" + i).join(" ");
    const chunks = splitSceneSpeech(story);
    expect(chunks.join(" ")).toBe(story);
    expect(chunks.every(c => c.length <= 240)).toBe(true);
  });
  it("speaks all chunks using only a local voice, then stops", () => {
    const speak = vi.fn();
    const cancel = vi.fn();
    const voice = { localService: true, lang: "en-US" };
    vi.stubGlobal("speechSynthesis", { speak, cancel, getVoices: () => [voice] });
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
    const { result, unmount } = renderHook(() => useDeviceSceneNarration());
    const story = "word ".repeat(100).trim();
    act(() => result.current.start(story));
    expect(result.current.active).toBe(true);
    expect(speak.mock.calls[0][0].voice).toBe(voice);
    for (let i = 0; i < splitSceneSpeech(story).length; i++) act(() => speak.mock.calls[i][0].onend());
    expect(result.current.active).toBe(false);
    unmount();
  });
  it("does not send a scene to a remote device voice", () => {
    const speak = vi.fn();
    vi.stubGlobal("speechSynthesis", { speak, cancel: vi.fn(), getVoices: () => [{ localService: false, lang: "en-US" }] });
    vi.stubGlobal("SpeechSynthesisUtterance", class {});
    const { result } = renderHook(() => useDeviceSceneNarration());
    act(() => result.current.start("Private story"));
    expect(speak).not.toHaveBeenCalled();
    expect(result.current.error).toContain("No installed English voice");
  });
});
