import "@testing-library/jest-dom/vitest";
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QuietGratitude } from "./QuietGratitude";

const profile = vi.hoisted(() => ({ user_id: "quiet-user", journal_e2e_enabled: false }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: profile.user_id }, profile }) }));
vi.mock("@/lib/lifePriorities", () => ({ localDateISO: () => "2026-01-01" }));

class Recognizer {
  static instance: Recognizer;
  onresult?: (event: unknown) => void;
  start() { Recognizer.instance = this; }
  stop = vi.fn();
  speak(words: string, isFinal: boolean) {
    this.onresult?.({ resultIndex: 0, results: [{ isFinal, 0: { transcript: words } }] });
  }
}

function Screen() {
  const [now, setNow] = useState(["Home", "", "", "", ""]);
  const [ahead, setAhead] = useState(["", "", "", "", ""]);
  return <QuietGratitude thanksgivingNow={now} thanksgivingNotYet={ahead}
    onThanksgivingNowChange={(index, text) => setNow(list => list.map((old, i) => index === i ? text : old))}
    onThanksgivingNotYetChange={(index, text) => setAhead(list => list.map((old, i) => index === i ? text : old))} />;
}

beforeEach(() => {
  profile.journal_e2e_enabled = false;
  sessionStorage.clear();
  vi.stubGlobal("SpeechRecognition", Recognizer);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); sessionStorage.clear(); });

describe("quiet gratitude", () => {
  it("places both final and interim speech on stop and lets the speaker move a thought", () => {
    render(<Screen />);
    fireEvent.click(screen.getByRole("button", { name: "Speak my thanks" }));
    act(() => {
      Recognizer.instance.speak("Thank you for morning coffee.", true);
      Recognizer.instance.speak("I'm hoping for a trip", false);
    });
    fireEvent.click(screen.getByRole("button", { name: "Stop and review" }));
    expect(Recognizer.instance.stop).toHaveBeenCalled();
    expect(screen.getByText("Home")).toBeInTheDocument();
    expect(screen.getByText("2 of 5")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "I'm hoping for a trip" }));
    fireEvent.click(screen.getByRole("button", { name: "Move to Now" }));
    expect(screen.getByText("3 of 5")).toBeInTheDocument();
    expect(screen.getByText("0 of 5")).toBeInTheDocument();
  });

  it("allows private typing without speech or a clear-text cache", () => {
    profile.journal_e2e_enabled = true;
    render(<Screen />);
    expect(screen.queryByRole("button", { name: "Speak my thanks" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Thank you for my family" } });
    fireEvent.click(screen.getByRole("button", { name: "Sort my words" }));
    expect(screen.getByText("My family")).toBeInTheDocument();
    expect(sessionStorage.length).toBe(0);
  });
});
