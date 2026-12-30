import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QuietStoryPlayer } from "./QuietStoryPlayer";
import type { WorkbookStory } from "@/lib/livingHope/workbookTypes";

const narrate = vi.hoisted(() => vi.fn());
vi.mock("@/lib/livingHope/sceneNarration", () => ({ getOrCreateSceneNarration: narrate }));
const sign = vi.fn();
const play = vi.fn();
const uploaded = { id: "morning", text: "A quiet morning.", title: "Morning", narration_storage_path: "user/morning.mp3" };
const written = { id: "evening", text: "A quiet evening.", title: "Evening" };
const ace = { id: "ace", text: "My ACE scene.", title: "ACE Is Working", narration_storage_path: "user/ace.mp3" };

function Player({ stories = [written, uploaded] }: { stories?: WorkbookStory[] }) {
  const [index, select] = useState<number | null>(null);
  return <QuietStoryPlayer stories={stories} suggestedIndex={1} selectedIndex={index}
    onSelectedIndexChange={select} readAceStory={() => ace} signRecording={sign} />;
}

function toggle() {
  fireEvent.click(screen.getByLabelText(/^(Play|Pause) narration$/));
}
function choose(value: number) {
  fireEvent.change(screen.getByLabelText("Choose another story"), { target: { value: String(value) } });
}

beforeEach(() => {
  sign.mockResolvedValue("https://example.test/recording.mp3");
  narrate.mockResolvedValue({ audioUrl: "https://example.test/generated.mp3" });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(async function (this: HTMLMediaElement) {
    play(this.src);
    this.dispatchEvent(new Event("play"));
  });
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (this: HTMLMediaElement) {
    this.dispatchEvent(new Event("pause"));
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("the quiet story step", () => {
  it("plays the suggested upload and resumes without generating or signing twice", async () => {
    render(<Player />);
    expect(screen.getByText("Morning", { selector: "h2" })).toBeInTheDocument();
    expect(sign).not.toHaveBeenCalled();
    toggle();
    await screen.findByLabelText("Pause narration");
    expect(sign).toHaveBeenCalledWith("user/morning.mp3");
    toggle();
    toggle();
    await waitFor(() => expect(play).toHaveBeenCalledTimes(2));
    expect(sign).toHaveBeenCalledTimes(1);
    expect(narrate).not.toHaveBeenCalled();
  });

  it("does not play a late response over the next story and supports the built-in ACE recording", async () => {
    let done!: (value: { audioUrl: string }) => void;
    narrate.mockReturnValueOnce(new Promise((resolve) => { done = resolve; }));
    render(<Player />);
    choose(0);
    toggle();
    expect(narrate).toHaveBeenCalledWith({ sceneId: "evening", text: "A quiet evening." });
    choose(-1);
    await act(async () => done({ audioUrl: "https://example.test/late.mp3" }));
    expect(play).not.toHaveBeenCalled();
    expect(screen.getByText(ace.title, { selector: "h2" })).toBeInTheDocument();
    toggle();
    await screen.findByLabelText("Pause narration");
    expect(sign).toHaveBeenCalledWith("user/ace.mp3");
    expect(play).toHaveBeenCalledExactlyOnceWith("https://example.test/recording.mp3");
  });

  it("keeps missing uploads private and offers local speech only by choice", async () => {
    sign.mockResolvedValueOnce("");
    const speak = vi.fn();
    vi.stubGlobal("speechSynthesis", { getVoices: () => [{ localService: true, lang: "en-US" }], speak, cancel: vi.fn() });
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
    render(<Player stories={[]} />);
    toggle();
    expect(await screen.findByRole("alert")).toHaveTextContent("recording couldn’t play");
    expect(narrate).not.toHaveBeenCalled();
    expect(speak).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Listen with device voice"));
    expect(speak.mock.calls[0][0].text).toEqual(ace.text);
  });

  it("keeps the ready URL after a browser gesture block and stops audio on exit", async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new DOMException("Gesture required", "NotAllowedError"));
    const { unmount } = render(<Player />);
    choose(0);
    toggle();
    expect(await screen.findByRole("alert")).toHaveTextContent("Tap Play again");
    toggle();
    await screen.findByLabelText("Pause narration");
    expect(narrate).toHaveBeenCalledTimes(1);
    vi.mocked(HTMLMediaElement.prototype.pause).mockClear();
    unmount();
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
  });
});
