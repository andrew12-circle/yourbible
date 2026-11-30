import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDailyBread } from "@/hooks/useDailyBread";
import { getLatestDailyBread } from "@/lib/livingHope/api";
import { createTimelineEvent, listPrayerRequests, listTimelineEvents } from "@/lib/prayer/api";
import { rowToPrayerRequest } from "@/lib/prayer/types";
import { DailyBreadToday, MorningDailyBread } from "./MorningDailyBread";

vi.mock("@/lib/livingHope/api", () => ({ getLatestDailyBread: vi.fn() }));
vi.mock("@/lib/prayer/api", () => ({
  createTimelineEvent: vi.fn(),
  listPrayerRequests: vi.fn(),
  listTimelineEvents: vi.fn(),
}));
vi.mock("@/components/prayer/PrayerScriptureReviewCard", () => ({
  PrayerScriptureReviewCard: ({ reference }: { reference: string }) => <li>{reference}</li>,
}));
vi.mock("./MorningVoiceField", () => ({
  MorningVoiceField: (props: { label: string; value: string; onChange: (text: string) => void }) =>
    <textarea aria-label={props.label} value={props.value} onChange={(event) => props.onChange(event.target.value)} />,
}));

const request = rowToPrayerRequest({
  id: "request-1", user_id: "user-1", title: "Work provision", status: "waiting",
  scripture_refs: [{ ref: "Philippians 4:19" }], prayer_text: "Provide work for our household.",
});

function Session() {
  const [today, setToday] = useState(false);
  const bread = useDailyBread("user-1", true);
  return (
    <>
      <button onClick={() => setToday(true)}>Open Today</button>
      {today ? (
        <>
          <DailyBreadToday userId="user-1" bread={bread} />
          <input aria-label="The one thing" defaultValue="Keep my existing priority" />
        </>
      ) : <MorningDailyBread userId="user-1" bread={bread} />}
    </>
  );
}

function openSession() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter><Session /></MemoryRouter></QueryClientProvider>);
}

describe("Daily Bread", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getLatestDailyBread).mockResolvedValue(null);
    vi.mocked(listPrayerRequests).mockResolvedValue([request]);
    vi.mocked(listTimelineEvents).mockResolvedValue([]);
  });

  it("carries a linked action into Today and retries a ledger update under the same ID", async () => {
    const event = {
      id: "event-1", user_id: "user-1", prayer_request_id: request.id, event_kind: "note" as const,
      title: "Daily Bread update", body: "The realtor called back.", occurred_at: "2026-11-30T15:00:00Z",
      link_ref: {}, created_at: "2026-11-30T15:00:00Z",
    };
    vi.mocked(createTimelineEvent).mockRejectedValueOnce(new Error("Connection dropped"));
    vi.mocked(createTimelineEvent).mockImplementationOnce(async () => {
      vi.mocked(listTimelineEvents).mockResolvedValue([event]);
      return event;
    });
    openSession();
    await screen.findByRole("option", { name: request.title });
    fireEvent.change(screen.getByLabelText("What do I need today?"), { target: { value: request.id } });
    expect(screen.getByText("Philippians 4:19")).toBeInTheDocument();
    expect(screen.getByText("What do I need to forgive or put right?")).toBeInTheDocument();
    expect(screen.getByLabelText("My Daily Bread prayer")).toHaveValue(request.prayer_text);
    fireEvent.change(screen.getByLabelText("Next faithful action"), { target: { value: "Call the realtor" } });
    fireEvent.click(screen.getByRole("button", { name: "Open Today" }));
    expect(screen.getByText("Call the realtor")).toBeInTheDocument();
    expect(screen.getByLabelText("The one thing")).toHaveValue("Keep my existing priority");
    expect(screen.getByRole("link", { name: request.title })).toHaveAttribute("href", "/prayer/requests/request-1");

    fireEvent.change(screen.getByLabelText("What changed?"), { target: { value: event.body } });
    const save = () => fireEvent.click(screen.getByRole("button", { name: "Save to Prayer ledger" }));
    save();
    expect(await screen.findByText(/Your text is still here/)).toBeInTheDocument();
    expect(screen.getByLabelText("What changed?")).toHaveValue(event.body);
    save();

    expect(await screen.findByText("Saved to the Prayer ledger.")).toBeInTheDocument();
    expect(await screen.findByText(event.body)).toBeInTheDocument();
    const [first, second] = vi.mocked(createTimelineEvent).mock.calls;
    expect(first).toEqual(second);
    expect(first).toEqual(["user-1", expect.objectContaining({ id: expect.any(String), prayerRequestId: request.id, body: event.body })]);
  });

  it("brings an open request and its previous action back on a later morning", async () => {
    vi.mocked(getLatestDailyBread).mockResolvedValue({
      reviewDate: "2025-01-01",
      snapshot: {
        requestId: request.id, requestTitle: request.title, scriptureRefs: ["Matthew 6:9–13"],
        prayer: "Give me wisdom.", action: "Make the first call",
      },
    });
    openSession();
    expect(await screen.findByText("Previous action · Make the first call")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("What do I need today?")).toHaveValue(request.id));
    expect(screen.getByLabelText("My Daily Bread prayer")).toHaveValue("Give me wisdom.");
    expect(screen.getByLabelText("Next faithful action")).toHaveValue("");
  });
});
