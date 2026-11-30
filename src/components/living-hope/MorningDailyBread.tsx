import { useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MorningVoiceField } from "@/components/living-hope/MorningVoiceField";
import PrayerRequestStatusBadge from "@/components/prayer/PrayerRequestStatusBadge";
import { PrayerScriptureReviewCard } from "@/components/prayer/PrayerScriptureReviewCard";
import type { useDailyBread } from "@/hooks/useDailyBread";
import { DAILY_BREAD_CONTEXT, DAILY_BREAD_SCRIPTURE } from "@/lib/livingHope/dailyBread";
import { createTimelineEvent, listTimelineEvents } from "@/lib/prayer/api";
import { lh } from "@/lib/livingHope/themeClasses";
import { cn } from "@/lib/utils";

type DailyBread = ReturnType<typeof useDailyBread>;

export function MorningDailyBread({ userId, bread }: { userId: string; bread: DailyBread }) {
  const requestSelectId = useId();
  const { selection, request, requests, latest } = bread;

  return (
    <section className={cn(lh.card, "mb-6 space-y-5 p-4 sm:p-5")} aria-labelledby={requestSelectId + "-heading"}>
      <div>
        <h2 id={requestSelectId + "-heading"} className={lh.titleMd}>Daily Bread</h2>
        <label htmlFor={requestSelectId} className="mb-2 block text-sm font-medium">What do I need today?</label>
        <select
          id={requestSelectId}
          className={cn(lh.input, "min-h-11 w-full")}
          value={selection?.requestId ?? ""}
          onChange={(event) => bread.select(event.target.value)}
          disabled={!requests.data}
        >
          <option value="">{requests.isPending ? "Loading prayer requests…" : "Choose a prayer request"}</option>
          {selection && !request && <option value={selection.requestId}>{selection.requestTitle}</option>}
          {requests.data?.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}
        </select>
        {requests.isError && (
          <div className="mt-2 text-sm" role="status">
            Couldn’t load prayer requests.{" "}
            <Button type="button" variant="link" className="h-auto p-0" onClick={() => void requests.refetch()}>Retry</Button>
          </div>
        )}
        {latest.isError && !selection && bread.draft.selection === undefined && (
          <p className="mt-2 text-sm text-muted-foreground">
            Couldn’t load your last Daily Bread request.{" "}
            <Button type="button" variant="link" className="h-auto p-0" onClick={() => void latest.refetch()}>Retry</Button>
          </p>
        )}
        {requests.data?.length === 0 && (
          <p className="mt-2 text-sm"><Link className="underline underline-offset-4" to="/prayer/requests/new">Add a prayer request</Link></p>
        )}
        {selection && requests.isSuccess && !request && (
          <p className="mt-2 text-sm text-muted-foreground">This request is no longer in your Prayer ledger. Choose another request to track updates.</p>
        )}
      </div>

      {selection && (
        <>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">What Scripture am I bringing into this prayer?</h3>
            <ul className="space-y-2">
              {selection.scriptureRefs.map((ref, index) => (
                <PrayerScriptureReviewCard key={ref} reference={ref} defaultOpen={index === 0} />
              ))}
            </ul>
            {selection.scriptureRefs.includes(DAILY_BREAD_SCRIPTURE) && <p className="text-sm text-muted-foreground">{DAILY_BREAD_CONTEXT}</p>}
          </div>

          <div>
            <h3 className="text-sm font-semibold">What do I need to forgive or put right?</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Father, who do I need to forgive? Is there anything I need to confess or make right?
              Take a moment to pray silently or aloud.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold">My prayer</h3>
            <MorningVoiceField multiline label="My Daily Bread prayer" value={selection.prayer}
              onChange={(prayer) => bread.edit({ prayer })} placeholder="Father, this is what I need today…" />
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold">What is my next faithful action?</h3>
            <MorningVoiceField label="Next faithful action" value={selection.action}
              onChange={(action) => bread.edit({ action })} placeholder="One step I can take today" />
            <p className="text-sm text-muted-foreground">This action will appear in Today.</p>
          </div>

          {request && <DailyBreadFollowUp key={request.id} userId={userId} bread={bread} requestId={request.id} />}
        </>
      )}
    </section>
  );
}

export function DailyBreadToday({ userId, bread }: { userId: string; bread: DailyBread }) {
  if (!bread.selection) return null;
  return (
    <section className={cn(lh.card, "mb-6 space-y-3 p-4 sm:p-5")} aria-label="Daily Bread in Today">
      <h2 className={lh.titleMd}>Daily Bread</h2>
      {bread.selection.action.trim() && (
        <div>
          <h3 className="text-sm font-semibold">Next faithful action</h3>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm">{bread.selection.action.trim()}</p>
        </div>
      )}
      {bread.request
        ? <DailyBreadFollowUp key={bread.request.id} userId={userId} bread={bread} requestId={bread.request.id} />
        : <p className="text-sm text-muted-foreground">{bread.selection.requestTitle}</p>}
    </section>
  );
}

function DailyBreadFollowUp({ userId, bread, requestId }: { userId: string; bread: DailyBread; requestId: string }) {
  const client = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  const timelineKey = ["daily-bread", "timeline", userId, requestId];
  const timeline = useQuery({ queryKey: timelineKey, queryFn: () => listTimelineEvents(userId, requestId) });
  const update = bread.draft.update?.requestId === requestId ? bread.draft.update : undefined;
  const events = (timeline.data ?? [])
    .filter(({ event_kind }) => ["note", "opportunity", "answered", "gratitude", "praise"].includes(event_kind))
    .slice(-3).reverse();

  async function saveUpdate() {
    if (lock.current || !update?.text.trim()) return;
    lock.current = true;
    setSaving(true);
    setMessage("");
    try {
      const saved = await createTimelineEvent(userId, {
        id: update.id,
        prayerRequestId: requestId,
        eventKind: "note",
        title: "Daily Bread update",
        body: update.text,
      });
      if (!saved) throw new Error("Update was not saved");
      bread.clearUpdate(update.id);
      client.setQueryData(timelineKey, (current: typeof timeline.data) =>
        [...(current ?? []).filter(({ id }) => id !== saved.id), saved]);
      void client.invalidateQueries({ queryKey: timelineKey });
      setMessage("Saved to the Prayer ledger.");
    } catch {
      setMessage("Couldn’t save this update. Your text is still here. Try again.");
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3 border-t border-border/60 pt-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link to={`/prayer/requests/${requestId}`} className="break-words text-sm font-semibold underline underline-offset-4">
          {bread.request?.title ?? bread.selection?.requestTitle}
        </Link>
        {bread.request && <PrayerRequestStatusBadge status={bread.request.status} />}
      </div>
      {bread.previousAction?.trim() && (
        <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">Previous action · {bread.previousAction.trim()}</p>
      )}
      {timeline.isError && (
        <p className="text-sm text-muted-foreground">
          Couldn’t load the request timeline.{" "}
          <Button type="button" variant="link" className="h-auto p-0" onClick={() => void timeline.refetch()}>Retry</Button>
        </p>
      )}
      {events.length > 0 && (
        <ul className="space-y-2" aria-label="Recent prayer updates">
          {events.map((event) => (
            <li key={event.id} className="rounded-md bg-muted/50 p-3 text-sm">
              <p className="text-xs text-muted-foreground">
                <time dateTime={event.occurred_at}>{new Date(event.occurred_at).toLocaleDateString()}</time>
                {" · "}{event.title}
              </p>
              {event.body && <p className="mt-1 whitespace-pre-wrap break-words">{event.body}</p>}
            </li>
          ))}
        </ul>
      )}
      <fieldset disabled={saving} className="space-y-2">
        <legend className="mb-2 text-sm font-semibold">What changed since I last prayed about this?</legend>
        <MorningVoiceField multiline rows={2} label="What changed?" value={update?.text ?? ""}
          onChange={(text) => { setMessage(""); bread.editUpdate(text); }}
          placeholder="A step you took, an answer, or what you’re still waiting for" />
        <Button type="button" variant="outline" disabled={saving || !update?.text.trim()} onClick={() => void saveUpdate()}>
          {saving ? "Saving…" : "Save to Prayer ledger"}
        </Button>
      </fieldset>
      {message && <p role="status" className="text-sm">{message}</p>}
    </div>
  );
}
