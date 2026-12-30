import "@testing-library/jest-dom/vitest";
import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QuietPrayer } from "./QuietPrayer";

vi.mock("./MorningConversationPanel", () => ({
  MorningConversationPanel: ({ entryId }: { entryId: string }) => <div>Journal {entryId}</div>,
}));
vi.mock("./MorningDailyBread", () => ({
  MorningDailyBread: ({ userId }: { userId: string }) => <div>Request picker {userId}</div>,
}));
vi.mock("./MorningDayAheadPrayer", () => ({ MorningDayAheadPrayer: () => null }));
vi.mock("./MorningPrayerHelp", () => ({ MorningPrayerHelp: () => null }));
vi.mock("./MorningPrayerReader", () => ({
  MorningPrayerReader: ({ recordingPath }: { recordingPath: string }) => <div>{recordingPath}</div>,
}));
vi.mock("./foundation/MorningAngelsPrayer", () => ({ MorningAngelsPrayer: () => <div>Protection prayer</div> }));
vi.mock("./foundation/MorningFoundationPanels", () => ({ MorningHopePrayer: () => null }));

type Props = ComponentProps<typeof QuietPrayer>;
const props: Props = {
  userId: "account-1",
  bread: { selection: {
    requestTitle: "Private need", prayer: "Private petition", action: "", requestId: "r", scriptureRefs: ["Philippians 4:19"],
  } } as Props["bread"],
  scripture: { source: "daily", reference: "James 4:1–3", readerHref: "/read", passage: "Unused preview" },
  scriptureReflection: "Private reflection",
  conversationEntryId: "entry-1", conversationBusy: false, conversationError: null, conversationPreview: null,
  workbook: { prayer_recordings: { covering: "covering-file" } } as Props["workbook"],
  covering: "", surrender: "", setCovering: vi.fn(), setSurrender: vi.fn(),
  onDayAheadPrayerChange: vi.fn(), onPrayerRecordingChange: vi.fn(),
};
const next = () => fireEvent.click(screen.getByRole("button", { name: "Next prayer prompt" }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Quiet prayer", () => {
  it("puts motives first, carries Scripture and the request, then closes in stillness", () => {
    render(<QuietPrayer {...props} />);
    expect(screen.getByRole("heading", { name: "Search My Heart" })).toBeVisible();
    expect(screen.queryByText("Private reflection")).toBeNull();
    next();
    expect(screen.getByRole("heading", { name: "What am I standing on?" })).toBeVisible();
    expect(screen.getByText("James 4:1–3")).toBeVisible();
    expect(screen.getByText("Private reflection")).toBeVisible();
    expect(screen.queryByText("Unused preview")).toBeNull();
    expect(screen.getByText(/Philippians 4:19/)).toBeVisible();
    next();
    expect(screen.getByText("Private petition")).toBeVisible();
    next();
    expect(screen.getByText(/Who do I need to forgive/)).toBeVisible();
    next();
    expect(screen.getByText(/send Your angels to guard us according to Your will/)).toBeVisible();
    next();
    expect(screen.getByRole("heading", { name: "Be still and listen" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Next prayer prompt" })).toBeDisabled();
  });

  it("opens the existing journal, request picker and saved recordings only on demand", async () => {
    render(<QuietPrayer {...props} />);
    expect(screen.queryByText("Journal entry-1")).toBeNull();
    expect(screen.queryByText("covering-file")).toBeNull();
    fireEvent.click(screen.getByText(/Daily Bread · Private need/));
    expect(await screen.findByText("Request picker account-1")).toBeVisible();
    fireEvent.click(screen.getByText(/Pray in my own words/));
    expect(await screen.findByText("Journal entry-1")).toBeVisible();
    fireEvent.click(screen.getByText("My prayers and recordings"));
    fireEvent.click(await screen.findByText("Covering"));
    expect(await screen.findByText("covering-file")).toBeVisible();
    fireEvent.click(screen.getByText("Angels and protection"));
    expect(await screen.findByText("Protection prayer")).toBeVisible();
  });

  it("never speaks personal entries or starts playback without a tap", () => {
    const speak = vi.fn();
    const cancel = vi.fn();
    vi.stubGlobal("speechSynthesis", { speak, cancel });
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
    const { unmount } = render(<QuietPrayer {...props} />);
    expect(speak).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Listen and pray" }));
    next();
    next();
    expect(speak).toHaveBeenCalledTimes(3);
    for (const [utterance] of speak.mock.calls) expect(utterance.text).not.toMatch(/Private|Unused preview/);
    cancel.mockClear();
    unmount();
    expect(cancel).toHaveBeenCalled();
  });
});
