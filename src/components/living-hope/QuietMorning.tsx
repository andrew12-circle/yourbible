import { useEffect, useState, type ComponentProps } from "react";
import { BookOpen, Headphones, Maximize2, Play, Sunrise } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/button";
import morningHall from "@/assets/morning-hall.webp";
import { parseWorshipMusicUrl } from "@/lib/livingHope/worshipMusic";
import { MorningVoiceField } from "./MorningVoiceField";
import { MorningGuidedExperience } from "./MorningGuidedExperience";
import { MorningStoryPanel } from "./MorningStoryPanel";
import { MorningWorshipMusic } from "./MorningWorshipMusic";
import { InlineReading } from "./MorningScriptureReading";
import { MorningScriptureActions } from "./MorningScriptureActions";
import { QuietGratitude } from "./QuietGratitude";
import { QuietPrayer } from "./QuietPrayer";
import "./quietMorning.css";

type Guided = ComponentProps<typeof MorningGuidedExperience>;
type Quiet = Pick<ComponentProps<typeof QuietPrayer>, "userId" | "bread"> & {
  onDefer: () => void;
  confirmed: boolean;
};

function QuietWorship({ worshipPlaylistUrl, worshipPlaylistHistory, onWorshipMusicChange }: Guided) {
  const music = parseWorshipMusicUrl(worshipPlaylistUrl);
  const link = music?.openUrl.startsWith("https://") ? music.openUrl : null;
  const [immersed, setImmersed] = useState(false);
  const [controls, setControls] = useState(true);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!immersed || !controls) return;
    const id = window.setTimeout(() => setControls(false), 5200);
    return () => window.clearTimeout(id);
  }, [controls, immersed]);
  const begin = () => { setControls(true); setImmersed(true); };
  const cue = "Picture the doors of the courts. Imagine Jesus holding you. Sing, pray in tongues or simply be still.";
  const alt = "Jesus embracing a man beside a wooden bench in the sunlit hall of the courts";
  return <section className="mx-auto w-full max-w-4xl" aria-label="Worship in the hall">
    <div className="quiet-hall">
      <img src={morningHall} alt={alt} />
      <div className="quiet-invitation">
        <h2 className="font-serif text-4xl sm:text-5xl">In the hall</h2>
        <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-slate-200">{cue}</p>
        {link ? <a className="quiet-play" href={link} target="_blank" rel="noopener noreferrer" onClick={begin}>
          <Play aria-hidden size={17} fill="currentColor" />Begin worship
        </a> : <button type="button" className="quiet-play" onClick={begin}>
          <Maximize2 aria-hidden size={17} />Enter the hall
        </button>}
        {link && <p className="mt-2 text-xs text-slate-300">Opens your saved music in {music?.label}.</p>}
        <div className="mt-1 flex flex-wrap justify-center gap-x-5 text-sm">
          {link && <button className="min-h-11" type="button" onClick={begin}>Without music</button>}
          <button className="inline-flex min-h-11 items-center gap-2" type="button" aria-expanded={editing}
            onClick={() => setEditing(!editing)}><Headphones aria-hidden size={16} />{editing ? "Close music settings" : link ? "Change music" : "Add my worship playlist"}</button>
        </div>
      </div>
    </div>
    {editing && <div className="mt-4"><MorningWorshipMusic url={worshipPlaylistUrl} history={worshipPlaylistHistory}
      onChange={next => { onWorshipMusicChange(next); setEditing(false); }} /></div>}
    <Dialog.Root open={immersed} onOpenChange={setImmersed}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-black" />
        <Dialog.Content className="fixed inset-0 z-[101] bg-[#100f10] text-white" aria-describedby={undefined}>
          <Dialog.Title className="sr-only">In the hall</Dialog.Title>
          <img className="h-full w-full object-contain" src={morningHall} alt={alt} />
          <button type="button" aria-label="Show worship controls" className="absolute inset-0 w-full"
            onClick={() => setControls(!controls)} />
          <div className={`pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/65 to-transparent px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-20 text-center transition-opacity duration-700 focus-within:opacity-100 motion-reduce:transition-none ${controls ? "opacity-100" : "opacity-0"}`}>
            <p className="mx-auto max-w-md font-serif text-xl">{cue}</p>
            <Dialog.Close className={`mt-5 min-h-11 rounded-full bg-white px-6 font-medium text-[#142338] ${controls ? "pointer-events-auto" : ""}`}>Return to my morning</Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </section>;
}

function QuietScripture({ scripture, scriptureBusy, scriptureError, onGenerateScripture, scriptureReflection, setScriptureReflection, quiet }: Guided & { quiet: Quiet }) {
  const [open, setOpen] = useState(false);
  const [reflect, setReflect] = useState(Boolean(scriptureReflection));
  return <section aria-label="Scripture reading" className="mx-auto my-auto w-full max-w-2xl py-6 text-center">
    <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-primary/10 text-primary"><BookOpen size={34} strokeWidth={1.5} aria-hidden /></div>
    {scripture ? <>
      <p className="mt-8 text-xs font-semibold uppercase tracking-[.18em] text-primary">{quiet.confirmed ? "Your reading" : "Open your Bible"}</p>
      <h2 className="mt-4 break-words font-serif text-4xl leading-snug sm:text-5xl">{scripture.reference}</h2>
      {scripture.planTitle && <p className="mt-3 text-muted-foreground">{scripture.planTitle}</p>}
      <Button variant="ghost" className="mt-6 min-h-11 text-base text-primary" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Use my physical Bible" : "Read here"}</Button>
      {open && <div className="my-4 space-y-6 text-left"><InlineReading scripture={scripture} /><MorningScriptureActions readerHref={scripture.readerHref} /></div>}
    </> : scriptureBusy ? <p className="my-6" role="status">Loading your passage…</p> :
      <div className="my-5 space-y-3"><p>Read a passage in your Bible.</p>
        {scriptureError && <p role="alert" className="text-sm text-muted-foreground">{scriptureError}</p>}
        <Button variant="outline" onClick={onGenerateScripture}>Get today’s passage</Button></div>}
    <div><Button variant="ghost" className="min-h-11 text-muted-foreground" aria-expanded={reflect} onClick={() => setReflect(!reflect)}>{reflect ? "Hide reflection" : "Add a reflection"}</Button></div>
    {reflect && <div className="mx-auto my-3 max-w-lg text-left"><MorningVoiceField value={scriptureReflection} onChange={setScriptureReflection} label="What stood out?" placeholder="A verse or thought to bring into prayer…" multiline /></div>}
    {scripture && !quiet.confirmed && <Button variant="link" className="min-h-11" onClick={quiet.onDefer}>Save for later</Button>}
  </section>;
}

function QuietToday({ dailyAssignment, setDailyAssignment }: Guided) {
  const [edit, setEdit] = useState(!dailyAssignment.mustDo.trim());
  return <section className="mx-auto my-auto w-full max-w-lg py-10 text-center">
    <Sunrise className="mx-auto mb-10 text-amber-700 dark:text-amber-400" strokeWidth={1.2} size={56} aria-hidden />
    <p className="text-xs font-semibold uppercase tracking-[.2em] text-primary">My one action</p>
    {edit ? <>
      <h2 className="my-6 font-serif text-3xl">What’s mine to do today?</h2>
      <MorningVoiceField label="My one action" value={dailyAssignment.mustDo} multiline placeholder="Speak or write one step…" onChange={mustDo => setDailyAssignment({ mustDo })} />
    </> : <>
      <h2 className="my-7 whitespace-pre-wrap break-words font-serif text-3xl leading-snug sm:text-4xl">{dailyAssignment.mustDo}</h2>
      <Button variant="ghost" className="min-h-11 text-primary" onClick={() => setEdit(true)}>Edit my step</Button>
    </>}
  </section>;
}

export function MorningExperience({ quiet, ...props }: Guided & { quiet?: Quiet }) {
  if (!quiet) return <MorningGuidedExperience {...props} />;
  switch (props.step.kind) {
    case "worship": return <QuietWorship {...props} />;
    case "thanksgiving": return <QuietGratitude {...props} />;
    case "scripture": return <QuietScripture {...props} quiet={quiet} />;
    case "prayer": return <QuietPrayer {...props} userId={quiet.userId} bread={quiet.bread} />;
    case "story": return <MorningStoryPanel compact stories={props.workbook?.stories ?? []}
      suggestedIndex={props.storySuggestedIndex} selectedIndex={props.storySelectedIndex}
      onSelectedIndexChange={props.onStorySelectedIndexChange} onAddStory={props.onAddStory}
      storyRecall={props.storyRecall} onStoryRecallChange={props.setStoryRecall} />;
    case "assignment": return <QuietToday {...props} />;
    default: return null;
  }
}
