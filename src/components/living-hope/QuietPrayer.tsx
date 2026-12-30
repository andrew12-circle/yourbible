import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSceneRehearsalPlayback } from "@/hooks/useSceneRehearsalPlayback";
import { DAILY_BREAD_SCRIPTURE } from "@/lib/livingHope/dailyBread";
import { MorningConversationPanel } from "./MorningConversationPanel";
import { MorningDailyBread } from "./MorningDailyBread";
import { MorningDayAheadPrayer } from "./MorningDayAheadPrayer";
import type { MorningGuidedExperience } from "./MorningGuidedExperience";
import { MorningPrayerHelp } from "./MorningPrayerHelp";
import { MorningPrayerReader } from "./MorningPrayerReader";
import { MorningAngelsPrayer } from "./foundation/MorningAngelsPrayer";
import { useMorningFoundation } from "./foundation/MorningFoundationContext";
import { MorningHopePrayer } from "./foundation/MorningFoundationPanels";

type Props = ComponentProps<typeof MorningDailyBread> & Pick<ComponentProps<typeof MorningGuidedExperience>,
  | "scripture" | "scriptureReflection" | "conversationEntryId" | "conversationPreview"
  | "conversationBusy" | "conversationError" | "workbook" | "covering" | "setCovering"
  | "surrender" | "setSurrender" | "onDayAheadPrayerChange" | "onPrayerRecordingChange"
>;

// Only these fixed prompts go to the device voice. Private requests and reflections stay out of speech synthesis.
const prompts = [
  {
    key: "heart", title: "Search My Heart", seconds: 26,
    text: "Father, why do I want what I’m asking for? Show me where fear, money or pride is steering me. Would I still choose Your will if the answer looked different?",
  },
  {
    key: "word", title: "What am I standing on?", seconds: 30,
    text: "Lord, help me understand this passage. What have You promised? What am I hoping for? Show me how to live out Your Word today.",
  },
  {
    key: "bread", title: "My daily bread", seconds: 32,
    text: "Father, You know what my family needs. I bring You this specific request. Please provide for us and give me the courage to put the people I serve first.",
  },
  {
    key: "forgive", title: "Forgive and make peace", seconds: 25,
    text: "Father, forgive me where I’ve gone wrong. Who do I need to forgive? Show me what I can put right today.",
  },
  {
    key: "cover", title: "Speak over today", seconds: 28,
    text: "Let all the earth and all the angels praise the Lord. I will speak truth and serve with love. Father, send Your angels to guard us according to Your will.",
  },
  {
    key: "listen", title: "Be still and listen", seconds: 35,
    text: "Father, I give You the outcome and the timing. Holy Spirit, what do You want me to know today? I’m listening.",
  },
];

// Mount on first use so a quiet prayer doesn't open the journal or download private recordings.
// Keep the editor mounted afterwards to preserve drafts when a section is folded.
function Option({ title, children }: { title: string; children: ReactNode }) {
  const [visited, setVisited] = useState(false);
  return (
    <details className="group/option min-w-0" onToggle={(event) => { if (event.currentTarget.open) setVisited(true); }}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 break-words">{title}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground group-open/option:rotate-90" aria-hidden />
      </summary>
      {visited && <div className="space-y-4 pb-5">{children}</div>}
    </details>
  );
}

export function QuietPrayer({
  userId, bread, scripture, scriptureReflection, conversationEntryId, conversationPreview,
  conversationBusy, conversationError, workbook, covering, setCovering, surrender,
  setSurrender, onDayAheadPrayerChange, onPrayerRecordingChange,
}: Props) {
  const { beat, index, running, remaining, voiceAvailable, voiceError, setVoiceEnabled, toggle, stop, go } =
    useSceneRehearsalPlayback(prompts);
  const paused = useMorningFoundation()?.sessionPaused;
  useEffect(() => { if (paused) stop(); }, [paused, stop]);

  const request = bread.selection;
  const reference = scripture?.reference.trim() || request?.scriptureRefs[0] || DAILY_BREAD_SCRIPTURE;
  const recordings = workbook?.prayer_recordings;
  const atEnd = index === prompts.length - 1 && remaining === 0;
  const play = () => {
    if (running) { stop(); return; }
    if (atEnd) go(0);
    setVoiceEnabled(voiceAvailable);
    toggle();
  };

  return (
    <section aria-label="Guided prayer" className="mx-auto w-full max-w-2xl space-y-6 py-3 sm:py-6">
      <div className="space-y-5" aria-live={running ? "off" : "polite"}>
        <p className="text-xs font-semibold uppercase tracking-[.18em] text-primary">A personal prayer</p>
        <h2 className="text-balance font-serif text-3xl leading-tight text-foreground sm:text-4xl">{beat.title}</h2>
        {beat.key === "word" && (
          <div className="space-y-2 [overflow-wrap:anywhere]">
            <p className="font-semibold text-primary">{reference}</p>
            {scriptureReflection.trim() && <p className="whitespace-pre-wrap leading-relaxed text-muted-foreground">{scriptureReflection}</p>}
            {request?.scriptureRefs.some((ref) => ref !== reference) && (
              <p className="text-sm text-muted-foreground">From my request · {request.scriptureRefs.filter((ref) => ref !== reference).join(" · ")}</p>
            )}
          </div>
        )}
        {beat.key === "bread" && request && (
          <div className="space-y-2 [overflow-wrap:anywhere]">
            <p className="font-semibold text-primary">{request.requestTitle}</p>
            {request.prayer.trim() && <p className="whitespace-pre-wrap leading-relaxed text-muted-foreground">{request.prayer}</p>}
          </div>
        )}
        <p className="font-serif text-xl leading-relaxed text-foreground">{beat.text}</p>
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0 rounded-full"
          aria-label="Previous prayer prompt" disabled={index === 0} onClick={() => go(index - 1)}>
          <ChevronLeft aria-hidden />
        </Button>
        <Button type="button" className="h-auto min-h-12 min-w-0 flex-1 whitespace-normal rounded-full bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
          disabled={paused} onClick={play}>
          {running ? <Pause aria-hidden /> : <Play aria-hidden />}
          {running ? "Pause prayer" : atEnd ? "Pray again" : voiceAvailable ? "Listen and pray" : "Read with pauses"}
        </Button>
        <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0 rounded-full"
          aria-label="Next prayer prompt" disabled={index === prompts.length - 1} onClick={() => go(index + 1)}>
          <ChevronRight aria-hidden />
        </Button>
      </div>
      {voiceError && <p role="status" className="text-sm text-muted-foreground">Voice playback stopped. Use the arrows to pray at your own pace.</p>}
      <div className="divide-y divide-border/60 border-y border-border/60" onClickCapture={running ? stop : undefined}>
        <Option title={request ? `Daily Bread · ${request.requestTitle}` : "Choose a Daily Bread request"}>
          <MorningDailyBread userId={userId} bread={bread} />
        </Option>
        <Option title="Pray in my own words · Journal">
          <MorningConversationPanel entryId={conversationEntryId} preview={conversationPreview} busy={conversationBusy} error={conversationError} />
          <MorningPrayerHelp entryId={conversationEntryId} />
        </Option>
        <Option title="My prayers and recordings">
          {workbook && <>
            <Option title="Angels and protection"><MorningAngelsPrayer /></Option>
            <Option title="Prayer for the day ahead">
              <MorningDayAheadPrayer value={workbook.day_ahead_prayer} onChange={onDayAheadPrayerChange}
                recordingPath={recordings?.day_ahead} onRecordingPathChange={(path) => onPrayerRecordingChange("day_ahead", path)} />
            </Option>
            <MorningHopePrayer />
          </>}
          <Option title="Covering">
            <MorningPrayerReader title="Covering" value={covering} onChange={setCovering}
              prayerKey="covering" recordingPath={recordings?.covering}
              onRecordingPathChange={workbook ? (path) => onPrayerRecordingChange("covering", path) : undefined} />
          </Option>
          <Option title="Surrender">
            <MorningPrayerReader title="Surrender" value={surrender} onChange={setSurrender}
              prayerKey="surrender" recordingPath={recordings?.surrender}
              onRecordingPathChange={workbook ? (path) => onPrayerRecordingChange("surrender", path) : undefined} />
          </Option>
        </Option>
      </div>
    </section>
  );
}
