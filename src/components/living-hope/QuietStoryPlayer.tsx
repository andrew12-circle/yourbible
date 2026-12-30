import { useEffect, useRef, useState } from "react";
import { ChevronDown, Loader2, Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { useDeviceSceneNarration } from "@/hooks/useDeviceSceneNarration";
import { getOrCreateSceneNarration } from "@/lib/livingHope/sceneNarration";
import type { WorkbookStory } from "@/lib/livingHope/workbookTypes";

type Props = {
  stories: WorkbookStory[];
  suggestedIndex: number;
  selectedIndex: number | null;
  onSelectedIndexChange: (index: number) => void;
  readAceStory: () => WorkbookStory;
  signRecording: (path: string) => Promise<string>;
};

function titleFor(story: WorkbookStory, index: number) {
  return story.title?.trim() || `Story ${index + 1}`;
}

function time(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
}

export function QuietStoryPlayer({ stories, suggestedIndex, selectedIndex, onSelectedIndexChange, readAceStory, signRecording }: Props) {
  const [ace] = useState(readAceStory);
  // The built-in ACE scene isn't an index in the saved workbook.
  const index = selectedIndex === -1 || !stories.length ? -1
    : selectedIndex != null && stories[selectedIndex] ? selectedIndex : suggestedIndex % stories.length;
  const story = stories[index] ?? ace;

  return (
    <section aria-label="Listen and visualize" className="mx-auto w-full max-w-xl">
      <div className="overflow-hidden rounded-[2rem] bg-gradient-to-b from-[#142338] via-[#273f59] to-[#111f32] px-5 py-8 text-center text-white shadow-lg sm:px-10 sm:py-10">
        <Narration key={index + ":" + story.id} story={story} title={titleFor(story, index)} signRecording={signRecording} />
        {stories.length > 0 && (
          <label className="relative mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold text-white hover:bg-white/10 focus-within:ring-2 focus-within:ring-white">
            Choose another story <ChevronDown aria-hidden className="h-4 w-4" />
            <select
              aria-label="Choose another story"
              className="absolute inset-0 h-full w-full cursor-pointer text-base text-black opacity-0"
              value={index}
              onChange={(event) => onSelectedIndexChange(Number(event.target.value))}
            >
              {stories.map((item, i) => <option key={item.id} value={i}>{titleFor(item, i)}</option>)}
              <option value={-1}>{ace.title}</option>
            </select>
          </label>
        )}
        {story.text.trim() && (
          <details key={story.id} className="mt-3 border-t border-white/15 pt-2">
            <summary className="cursor-pointer py-3 text-sm text-slate-200">Read the story</summary>
            <p className="max-h-[45vh] overflow-y-auto whitespace-pre-wrap break-words px-1 text-left font-serif text-lg leading-relaxed" tabIndex={0}>{story.text}</p>
          </details>
        )}
      </div>
      <p className="mx-auto mt-6 max-w-sm text-center font-serif text-lg italic leading-relaxed text-foreground">Father, I give You the outcome and the timing. Show me what’s mine to do.</p>
    </section>
  );
}

type NarrationProps = Pick<Props, "signRecording"> & { story: WorkbookStory; title: string };

function Narration({ story, title, signRecording }: NarrationProps) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const device = useDeviceSceneNarration();
  const hasRecording = Boolean(story.narration_storage_path || story.narration_audio_url);
  const canRead = Boolean(story.text.trim());

  useEffect(() => {
    const el = audio.current;
    return () => {
      el?.pause();
      el?.removeAttribute("src");
    };
  }, []);

  function failed(el: HTMLAudioElement) {
    if (audio.current !== el) return;
    el.removeAttribute("src");
    setElapsed(0);
    setDuration(0);
    setPlaying(false);
    setPending(false);
    setError(hasRecording
      ? "Your recording couldn’t play. Retry or choose another story."
      : "Narration is unavailable. Retry or read the story below.");
  }

  async function toggle() {
    const el = audio.current;
    if (!el || pending) return;
    if (playing) {
      el.pause();
      return;
    }
    device.stop();
    setError("");
    setPending(true);
    try {
      if (!el.getAttribute("src")) {
        // An unavailable upload must never silently trigger a paid text-to-speech request.
        let url = story.narration_audio_url;
        if (story.narration_storage_path) url = await signRecording(story.narration_storage_path) || url;
        if (!hasRecording && canRead) {
          url = (await getOrCreateSceneNarration({ sceneId: story.id, text: story.text })).audioUrl;
        }
        if (audio.current !== el) return;
        if (!url) return failed(el);
        el.src = url;
      }
      await el.play();
    } catch (cause) {
      if (audio.current !== el) return;
      if (cause && typeof cause === "object" && "name" in cause && cause.name === "NotAllowedError" && el.getAttribute("src")) {
        // iOS can require a fresh tap after the recording has been prepared.
        setError("Your story is ready. Tap Play again to listen.");
      } else {
        failed(el);
      }
    } finally {
      if (audio.current === el) setPending(false);
    }
  }

  function seek(seconds: number) {
    if (audio.current && duration) audio.current.currentTime = Math.max(0, Math.min(duration, seconds));
  }

  return (
    <>
      <audio
        ref={audio}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={(event) => failed(event.currentTarget)}
        onTimeUpdate={(event) => setElapsed(event.currentTarget.currentTime)}
        onDurationChange={({ currentTarget }) => setDuration(Number.isFinite(currentTarget.duration) ? currentTarget.duration : 0)}
      />
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-100" role="status">
        {pending ? "Preparing story…" : device.active || playing ? "Now playing" : hasRecording ? "My recording" : "My story"}
      </p>
      <h2 className="mt-4 break-words font-serif text-3xl leading-tight text-white">{title}</h2>
      <p className="mt-3 text-sm text-slate-200">Close your eyes. Picture the room, the light and the people around you.</p>
      <div className="mx-auto mt-6 max-w-sm">
        <div aria-hidden className="flex h-16 items-center justify-between gap-0.5">
          {Array.from({ length: 48 }, (_, i) => (
            <span key={i} className={duration && i / 48 < elapsed / duration ? "w-[3px] rounded-full bg-amber-200" : "w-[3px] rounded-full bg-slate-400"}
              style={{ height: 5 + Math.abs(Math.sin(i * 0.45) * Math.cos(i * 1.8)) * Math.sin(i * Math.PI / 48) * 57 }} />
          ))}
        </div>
        <input
          className="mt-1 block h-5 w-full cursor-pointer accent-amber-200 disabled:cursor-default disabled:opacity-40"
          aria-label="Story playback position" type="range" min={0} step={1} max={duration || 1}
          value={Math.min(elapsed, duration)} disabled={!duration || device.active} onChange={(event) => seek(Number(event.target.value))}
        />
        <div className="flex justify-between text-xs tabular-nums text-slate-200"><span>{time(elapsed)}</span><span>{duration ? time(duration) : "–:––"}</span></div>
      </div>
      <div className="mt-4 flex items-center justify-center gap-6">
        {[-10, 0, 10].map(delta => {
          if (delta === 0) return (
            <button key={delta} type="button" aria-label={playing ? "Pause narration" : "Play narration"}
              onClick={() => void toggle()} disabled={pending || device.active || (!hasRecording && !canRead)}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-slate-900 shadow-md disabled:opacity-60">
              {pending ? <Loader2 className="h-6 w-6 animate-spin" /> : playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </button>
          );
          const Icon = delta < 0 ? RotateCcw : RotateCw;
          return (
            <button key={delta} type="button" disabled={!duration || device.active} aria-label={delta < 0 ? "Back 10 seconds" : "Forward 10 seconds"}
              className="relative flex h-12 w-12 items-center justify-center rounded-full text-white disabled:opacity-40" onClick={() => seek(elapsed + delta)}>
              <Icon className="h-7 w-7" strokeWidth={1.4} /><span className="absolute pt-1 text-[9px] font-bold">10</span>
            </button>
          );
        })}
      </div>
      {!hasRecording && !device.active && !playing && !duration && <p className="mt-4 text-xs text-slate-300">{canRead ? "Play uses ElevenLabs and reuses saved narration." : "There’s no text or recording for this story yet."}</p>}
      {error && !device.active && <p role="alert" className="mt-4 text-sm text-amber-100">{error}</p>}
      {device.supported && canRead && !playing && !pending && (error || device.active || !hasRecording) && (
        <button type="button" className="mt-2 min-h-11 rounded-full border border-white/30 px-4 text-sm text-white"
          onClick={() => device.active ? device.stop() : device.start(story.text)}>
          {device.active ? "Stop device voice" : "Listen with device voice"}
        </button>
      )}
      {device.error && !playing && <p role="alert" className="mt-2 text-sm text-amber-100">{device.error}</p>}
    </>
  );
}
