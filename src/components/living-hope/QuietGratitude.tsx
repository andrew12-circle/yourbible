import { useEffect, useState } from "react";
import { Mic, Pencil, Square } from "lucide-react";
import { useJournalCloudAiPermission } from "@/components/journal/JournalAiPrivacy";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { composeLiveDictationDisplay, mergeDictatedText, useSpeechDictation } from "@/hooks/useSpeechDictation";
import { localDateISO } from "@/lib/lifePriorities";
import { arrangeGratitude } from "@/lib/livingHope/quietGratitude";
import { THANKSGIVING_ITEM_COUNT, type ThanksgivingLists } from "@/lib/livingHope/morningRitual";
import { useMorningFoundation } from "./foundation/MorningFoundationContext";

type Props = {
  thanksgivingNow: string[];
  thanksgivingNotYet: string[];
  onThanksgivingNowChange: (index: number, value: string) => void;
  onThanksgivingNotYetChange: (index: number, value: string) => void;
};
type Group = keyof ThanksgivingLists;
type Edit = { group: Group; index: number; text: string };
const labels = { now: "Now", notYet: "Ahead" };
const actionStyle = "h-12 w-full rounded-full bg-slate-900 text-base text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white";

function readDraft(key: string, allowed: boolean) {
  const empty = { source: "", original: "" };
  if (!allowed) return empty;
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null");
    if (typeof value?.source === "string" && typeof value?.original === "string") return value as typeof empty;
  } catch { /* Temporary browser storage is optional. */ }
  return empty;
}

export function QuietGratitude(props: Props) {
  const { user, profile } = useAuth();
  const cloudAllowed = useJournalCloudAiPermission();
  const allowed = Boolean(cloudAllowed && user && profile?.user_id === user.id && !profile.journal_e2e_enabled);
  const draftKey = `yb-quiet-gratitude:${user?.id ?? "guest"}:${localDateISO()}`;
  // Dispose the recognizer and in-memory transcript when the signed-in person changes.
  return <GratitudeSession key={user?.id ?? "guest"} {...props} allowed={allowed} draftKey={draftKey} />;
}

function GratitudeSession({ thanksgivingNow, thanksgivingNotYet, onThanksgivingNowChange, onThanksgivingNotYetChange, allowed, draftKey }: Props & { allowed: boolean; draftKey: string }) {
  const [draft, setDraft] = useState(() => readDraft(draftKey, allowed));
  const [partial, setPartial] = useState("");
  const [typed, setTyped] = useState(Boolean(draft.source));
  const [edit, setEdit] = useState<Edit | null>(null);
  const [message, setMessage] = useState("");
  const lock = useMorningFoundation()?.onEditingChange;
  const { listening, start, stop, supported, error } = useSpeechDictation({
    onAppend: chunk => {
      if (allowed) setDraft(previous => ({ ...previous, source: mergeDictatedText(previous.source, chunk) }));
    },
    onInterim: words => { if (allowed) setPartial(words); },
  });
  const transcript = composeLiveDictationDisplay(draft.source, partial);
  const lists = { now: thanksgivingNow, notYet: thanksgivingNotYet };
  const change = { now: onThanksgivingNowChange, notYet: onThanksgivingNotYetChange };
  const preview = listening ? arrangeGratitude(lists, transcript).lists : lists;
  const canSpeak = allowed && supported;
  const inputVisible = !listening && (!canSpeak || typed || Boolean(error || transcript));
  const busy = listening || Boolean(edit);

  useEffect(() => {
    if (!busy) return;
    lock?.(true);
    return () => lock?.(false);
  }, [busy, lock]);

  useEffect(() => {
    if (!allowed) {
      stop();
      setPartial("");
    }
  }, [allowed, stop]);

  useEffect(() => {
    try {
      if (allowed && (transcript || draft.original)) {
        sessionStorage.setItem(draftKey, JSON.stringify({ source: transcript, original: draft.original }));
      } else sessionStorage.removeItem(draftKey);
    } catch { /* Continue in memory when browser storage is disabled. */ }
  }, [allowed, draftKey, transcript, draft.original]);

  function review() {
    // The speech hook clears its interim result on stop. Include those last words first.
    const words = transcript.trim();
    if (listening) stop();
    setPartial("");
    const { lists: next, added, extra } = arrangeGratitude(lists, words);
    if (!added) {
      setDraft(previous => ({ ...previous, source: words }));
      setMessage(extra.length ? "That list is full. Your words are still below. Move an item or change its heading." : "Try another thought or type it below.");
      setTyped(true);
      return;
    }
    for (const group of ["now", "notYet"] as const) {
      next[group].forEach((text, i) => {
        if (text !== lists[group][i]) change[group](i, text);
      });
    }
    setDraft({
      original: [draft.original, words].filter(Boolean).join("\n"),
      source: extra.map(item => `${labels[item.group]}: ${item.text}`).join("\n"),
    });
    setTyped(extra.length > 0);
    setMessage(extra.length ? "Some thoughts didn't fit. Review the extra words below. Only the two lists go into your journal." : "Tap a thought to edit it or move it. You can finish later.");
  }

  function move(targetIndex: number) {
    if (!edit || targetIndex < 0) return;
    const other = edit.group === "now" ? "notYet" : "now";
    change[edit.group](edit.index, lists[other][targetIndex]);
    change[other](targetIndex, edit.text.trim());
    setEdit(null);
  }

  return <section className="mx-auto w-full max-w-lg space-y-6 py-3 text-foreground" aria-label="Gratitude">
    <div className="space-y-2 text-center">
      <h2 className="font-serif text-3xl">Just talk to God.</h2>
      <p className="text-base text-muted-foreground">Five now. Five ahead.</p>
    </div>

    {listening ? <div className="space-y-3 text-center">
      <div className="flex h-16 items-center justify-center gap-1 text-[#3676B4] dark:text-blue-300" aria-hidden>
        {Array.from({ length: 33 }, (_, i) => <span key={i} className="w-1 rounded-full bg-current motion-safe:animate-pulse"
          style={{ height: 5 + Math.abs(Math.sin(i * 1.42) * Math.sin(i * Math.PI / 32)) * 53, animationDelay: `${i * 65}ms` }} />)}
      </div>
      <p role="status" className="text-sm font-semibold text-primary">Listening…</p>
      <Button type="button" className={actionStyle} onClick={review}><Square className="h-4 w-4 fill-current" /> Stop and review</Button>
    </div> : !edit && <div className="space-y-3 text-center">
      <p className="mx-auto max-w-sm text-sm leading-relaxed text-muted-foreground">
        {canSpeak ? "Speak freely, in any order." : "Type freely, in any order."} Try “I’m thankful for…” and “I’m trusting You for…”
      </p>
      {canSpeak && <Button type="button" className={actionStyle} onClick={() => { setMessage(""); start(); }}>
        <Mic className="h-5 w-5" />{transcript ? "Keep speaking" : "Speak my thanks"}
      </Button>}
      {!canSpeak && <p className="text-sm text-muted-foreground">{allowed ? "Live dictation isn’t available in this browser." : "Voice entry is off for private journals or while your settings load."}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!inputVisible && <Button type="button" variant="ghost" className="min-h-11 text-primary" onClick={() => setTyped(true)}>Type instead</Button>}
      {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
      {inputVisible && <>
        <Textarea aria-label="Your words" rows={3} className="text-base" placeholder="One thought per line, or write naturally…"
          value={transcript} onChange={event => { setPartial(""); setDraft({ ...draft, source: event.target.value }); }} />
        <Button type="button" variant="outline" className="min-h-11 rounded-full px-6" disabled={!transcript.trim()} onClick={review}>Sort my words</Button>
      </>}
    </div>}

    <div className="divide-y divide-border">
      {(["now", "notYet"] as const).map(group => {
        const other = group === "now" ? "notYet" : "now";
        const empty = lists[other].findIndex(text => !text.trim());
        const count = preview[group].filter(value => value.trim()).length;
        return <section key={group} className="space-y-2 py-4" aria-label={labels[group]}>
          <div className="flex items-baseline justify-between">
            <h3 className="text-lg font-semibold">{labels[group]}</h3>
            <span className={group === "now" ? "font-semibold text-teal-700 dark:text-teal-300" : "font-semibold text-[#286196] dark:text-blue-300"}>{count} of {THANKSGIVING_ITEM_COUNT}</span>
          </div>
          {!count && <p className="text-sm text-muted-foreground">{group === "now" ? "Gifts already in your life." : "Hopes you’re praying for."}</p>}
          {preview[group].map((text, index) => !text.trim() ? null : edit?.group === group && edit.index === index ?
            <div className="space-y-2" key={index}>
              <Textarea autoFocus rows={2} aria-label="Edit this thought" value={edit.text} className="text-base" onChange={e => setEdit({ ...edit, text: e.target.value })} />
              <div className="flex flex-wrap gap-2">
                <Button type="button" className="min-h-11" onClick={() => { change[group](index, edit.text.trim()); setEdit(null); }}>{edit.text.trim() ? "Done" : "Remove"}</Button>
                {empty >= 0 ? <Button type="button" variant="outline" className="min-h-11" disabled={!edit.text.trim()} onClick={() => move(empty)}>Move to {labels[other]}</Button> :
                  <select className="min-h-11 max-w-full rounded-md border bg-background px-2 text-sm" aria-label={`Swap with a thought in ${labels[other]}`} defaultValue="" disabled={!edit.text.trim()} onChange={e => move(Number(e.target.value))}>
                    <option disabled value="">Swap with {labels[other]}…</option>
                    {lists[other].map((value, i) => <option key={i} value={i}>{value}</option>)}
                  </select>}
                <Button type="button" variant="ghost" className="min-h-11" onClick={() => setEdit(null)}>Cancel</Button>
              </div>
            </div>
            : <button type="button" key={index} disabled={busy} className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-base hover:text-primary disabled:pointer-events-none"
                onClick={() => setEdit({ group, index, text })}>
              <span className="min-w-0 break-words">{text}</span>
              {!busy && <Pencil aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />}
            </button>)}
        </section>;
      })}
    </div>
    {(draft.original || listening) && <details className="text-sm text-muted-foreground">
      <summary className="min-h-11 cursor-pointer">Original words</summary>
      <p className="whitespace-pre-wrap break-words">{[draft.original, listening && transcript].filter(Boolean).join("\n")}</p>
      <p className="mt-2">Only the two lists go into your journal.</p>
      {!listening && <Button type="button" variant="ghost" className="min-h-11" onClick={() => setDraft({ ...draft, original: "" })}>Clear original words</Button>}
    </details>}
  </section>;
}
