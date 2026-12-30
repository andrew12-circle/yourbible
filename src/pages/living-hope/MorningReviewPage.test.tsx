import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { emptyWorkbook } from "@/lib/livingHope/workbookTypes";
import { emptyMorningRitualDraftFields, saveMorningRitualDraft } from "@/lib/livingHope/morningRitualDraft";
import { buildRitualSteps } from "@/lib/livingHope/morningRitual";
import { quietSteps } from "@/lib/livingHope/quietMorning";
import MorningReviewPage from "./MorningReviewPage";

const data = vi.hoisted(() => ({
  saved: vi.fn(async () => ({ id: "review" })),
  progress: vi.fn(async () => true), sync: vi.fn(async () => "journal"),
  ensure: vi.fn(async () => "journal"), flush: vi.fn(), update: vi.fn(), action: "Call the family",
}));
const workbook = { ...emptyWorkbook(), stories: [{ id: "sample", title: "My scene", text: "My saved story" }] };
vi.mock("framer-motion", async (original) => ({
  ...await original<typeof import("framer-motion")>(), useReducedMotion: () => true,
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "owner" }, profile: { user_id: "owner" }, loading: false }) }));
vi.mock("@/hooks/useAppShellMode", () => ({ useAppShellMode: () => ({ showHubShell: true }) }));
vi.mock("@/hooks/useKeyboardInset", () => ({ useVisualViewportMetrics: () => ({ viewportHeight: 844 }) }));
vi.mock("@/hooks/useLivingHope", () => ({ useLivingHope: () => ({ busy: false, goals: [], setTodayReview: data.update }) }));
vi.mock("@/hooks/useLivingHopeWorkbook", () => ({ useLivingHopeWorkbook: () => ({ workbook, busy: false, flush: data.flush }) }));
vi.mock("@/hooks/useDailyBread", () => ({ useDailyBread: () => ({
  draft: {}, selection: { action: data.action, scriptureRefs: [], prayer: "", requestTitle: "Daily request" }, setDraft: data.update,
}) }));
vi.mock("@/hooks/useMorningConversationEntry", () => ({ useMorningConversationEntry: () => ({
  entryId: null, ensureEntry: data.ensure, refreshPreview: data.update, syncThanksgiving: data.sync,
}) }));
vi.mock("@/hooks/useMorningScripture", () => ({ useMorningScripture: () => ({
  scripture: { source: "reading-plan", reference: data.progress.mock.calls.length ? "Jhn 4" : "Jhn 3",
    readerHref: "/read/Jhn/3", planDay: { plan: { id: "john-21" }, dayIndex: 3 } },
  ensureScripture: data.ensure, completeCurrentPlanDay: data.progress,
}) }));
vi.mock("@/lib/livingHope/api", () => ({ saveMorningReview: data.saved }));
vi.mock("@/lib/habits/api", () => ({ completeDailyAlignmentHabit: async () => true }));
vi.mock("@/lib/livingHope/morningReviewJournal", () => ({
  defaultMorningReviewDate: () => "2026-12-30", syncMorningReviewToJournal: async () => ({ entryId: "journal" }),
}));
vi.mock("@/components/living-hope/MorningSessionComplete", () => ({
  MorningSessionComplete: ({ entryId }: { entryId: string }) => <p>Saved {entryId}</p>,
}));
vi.mock("@/components/living-hope/MorningVoiceField", () => ({
  MorningVoiceField: ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) =>
    <textarea aria-label={label} value={value} onChange={e => onChange(e.target.value)} />,
}));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function open() {
  render(<MemoryRouter initialEntries={["/living-hope/review"]}><MorningReviewPage /></MemoryRouter>);
}
async function tap(name: string) {
  const button = await screen.findByRole("button", { name }, { timeout: 4000 });
  await waitFor(() => expect(button).not.toBeDisabled());
  await act(async () => { fireEvent.click(button); });
}

it("goes straight to worship, saves both lists, carries the actual reading and finishes with a single editable action", async () => {
  open();
  expect(await screen.findByText("In the hall")).toBeTruthy();
  await tap("Continue to Gratitude");
  fireEvent.change(await screen.findByLabelText("Your words", {}, { timeout: 6000 }), { target: { value: "I am grateful for rest. I pray for wisdom." } });
  await tap("Sort my words");
  await tap("Continue to Scripture");
  expect(await screen.findByText("Jhn 3")).toBeTruthy();
  await tap("I’ve read it");
  expect(await screen.findByText("Search My Heart")).toBeTruthy();
  await tap("Next prayer prompt");
  expect(await screen.findByText("Jhn 3")).toBeTruthy();
  await tap("Continue to Story");
  expect(await screen.findByRole("heading", { name: "My scene" })).toBeTruthy();
  await tap("Continue to Today");
  expect(await screen.findByText("Call the family")).toBeTruthy();
  await tap("Edit my step");
  fireEvent.change(await screen.findByRole("textbox", { name: "My one action" }), { target: { value: "Call at ten" } });
  await tap("Save and finish");
  expect(await screen.findByText("Saved journal")).toBeTruthy();
  expect(data.progress).toHaveBeenCalledTimes(1);
  expect(data.saved).toHaveBeenCalledWith("owner", expect.objectContaining({
    connection_notes: expect.objectContaining({ scripture_ref: "Jhn 3",
      daily_assignment: expect.objectContaining({ mustDo: "Call at ten" }),
      thanksgiving_now: expect.arrayContaining(["Rest"]),
      thanksgiving_not_yet: expect.arrayContaining(["I pray for wisdom"]),
    }),
  }));
}, 40000);

it("resumes a quiet draft and leaves a deferred plan day out of the completion record", async () => {
  saveMorningRitualDraft("owner", { ...emptyMorningRitualDraftFields(), steps: quietSteps,
    stepIndex: 2, quietMode: true, guidedMode: true, expressMode: false });
  open();
  await tap("Save for later");
  expect(await screen.findByText("Search My Heart")).toBeTruthy();
  await tap("Continue to Story");
  await tap("Continue to Today");
  await tap("Save and finish");
  expect(await screen.findByText("Saved journal")).toBeTruthy();
  expect(data.progress).not.toHaveBeenCalled();
  expect(data.saved).toHaveBeenCalledWith("owner", expect.objectContaining({
    connection_notes: expect.objectContaining({ scripture_ref: undefined }),
  }));
}, 30000);

it("keeps classic drafts on the same original step", async () => {
  const steps = buildRitualSteps(workbook, []);
  saveMorningRitualDraft("owner", { ...emptyMorningRitualDraftFields(), steps,
    stepIndex: steps.findIndex(s => s.kind === "scripture"), guidedMode: true, expressMode: false });
  open();
  expect(await screen.findByText("My physical Bible")).toBeTruthy();
});
