import { DailyBreadToday, MorningDailyBread } from "@/components/living-hope/MorningDailyBread";
import { pauseWorshipPrayer, startWorshipPrayer } from "@/lib/livingHope/morningWorshipPrayer";
import { useDailyBread } from "@/hooks/useDailyBread";
import { MorningFoundationContext } from "@/components/living-hope/foundation/MorningFoundationContext";
import { carryMorningAction, emptyMorningFoundationSession, initializeMorningFoundationSession, parseMorningFoundation, parseMorningFoundationSession, type MorningFoundationSession } from "@/lib/livingHope/morningFoundation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { LivingHopeChrome } from "@/components/living-hope/LivingHopeChrome";
import { MorningFormulaSessionTimer } from "@/components/living-hope/MorningFormulaSessionTimer";
import { flushMorningInlineJournals } from "@/components/living-hope/MorningFormulaInlineJournal";
import { MorningSessionFooter } from "@/components/living-hope/MorningSessionFooter";
import { MorningSessionComplete } from "@/components/living-hope/MorningSessionComplete";
import { flushJournalDocument, peekJournalDocument } from "@/lib/journal/journalDocuments";
import { MorningSessionHero } from "@/components/living-hope/MorningSessionHero";
import { MorningRitualStepPanels } from "@/components/living-hope/MorningRitualStepPanels";
import { MorningExperience } from "@/components/living-hope/QuietMorning";
import { QuietOptions, QuietProgress } from "@/components/living-hope/QuietNavigation";
import { confirmReading, quietSteps, quietStepIndex, readingFromReceipt, type MorningReadingReceipt } from "@/lib/livingHope/quietMorning";
import { appendWorkbookStory } from "@/components/living-hope/MorningStoryPanel";
import { useLivingHope } from "@/hooks/useLivingHope";
import { useLivingHopeWorkbook } from "@/hooks/useLivingHopeWorkbook";
import { useMorningScripture } from "@/hooks/useMorningScripture";
import { useMorningConversationEntry } from "@/hooks/useMorningConversationEntry";
import { useMorningFormulaTimer } from "@/hooks/useMorningFormulaTimer";
import {
  clearMorningRitualDraftForUser,
  resolveDraftStepIndex,
  useMorningRitualDraftPersistence,
} from "@/hooks/useMorningRitualDraft";
import { supabase } from "@/integrations/supabase/client";
import { saveMorningReview, type GoalTouch } from "@/lib/livingHope/api";
import { extractWorshipNote } from "@/lib/livingHope/morningConversationJournal";
import {
  defaultMorningReviewDate,
  syncMorningReviewToJournal,
} from "@/lib/livingHope/morningReviewJournal";
import { DEFAULT_COVERING_PRAYER } from "@/lib/livingHope/coveringPrayer";
import {
  DEFAULT_SURRENDER_PRAYER,
  buildRitualSteps,
  clampRitualStepIndex,
  compactThanksgivingLists,
  emptyConnectionNotes,
  emptyDailyAssignment,
  emptyThanksgivingLists,
  parseConnectionNotes,
  parseThanksgivingLists,
  ritualStepSubtitle,
  ritualStepLabel,
  ritualStepKey,
  type DailyAssignment,
  type MorningConnectionNotes,
} from "@/lib/livingHope/morningRitual";
import type { MorningRitualDraft } from "@/lib/livingHope/morningRitualDraft";
import { livingHopeDaySeed } from "@/lib/livingHope/workbookProgress";
import { isLocalModeNotified } from "@/lib/livingHope/livingHopeLocalStore";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { toast } from "@/hooks/use-toast";
import { lh } from "@/lib/livingHope/themeClasses";
import { clearMorningScriptureTimer } from "@/lib/livingHope/morningScriptureTimer";
import {
  clearMorningFormulaTimer,
} from "@/lib/livingHope/morningFormulaTimer";
import { formatFormalGreetingName, resolveProfileDisplayName } from "@/lib/profile/displayName";
import { cn } from "@/lib/utils";
import { completeDailyAlignmentHabit } from "@/lib/habits/api";
import { localDateISO } from "@/lib/lifePriorities";

export default function MorningReviewPage() {
  const auth = useAuth();
  return <MorningReviewSession key={`${auth.user?.id ?? "guest"}:${localDateISO()}`} auth={auth} />;
}

function MorningReviewSession({ auth }: { auth: ReturnType<typeof useAuth> }) {
  const { user, profile, loading } = auth;
  const navigate = useNavigate();
  const { busy, goals, letter, load, todayReview, setTodayReview } = useLivingHope(user?.id);
  const { busy: wbBusy, workbook, update: updateWorkbook, save: saveWorkbook, flush: flushWorkbook } = useLivingHopeWorkbook(user?.id);
  const [searchParams] = useSearchParams();
  const {
    scripture: nextReading,
    busy: scriptureBusy,
    error: scriptureError,
    generateDaily,
    ensureScripture,
    completeCurrentPlanDay,
  } = useMorningScripture(user?.id);
  const {
    entryId: conversationEntryId,
    preview: conversationPreview,
    busy: conversationBusy,
    error: conversationError,
    ensureEntry: ensureConversationEntry,
    refreshPreview: refreshConversationPreview,
    syncThanksgiving: syncThanksgivingToJournal,
  } = useMorningConversationEntry(user?.id);

  const [quietMode, setQuietMode] = useState(() => !["structured", "express", "guided"].includes(searchParams.get("mode") ?? ""));
  const [sessionDate] = useState(localDateISO);
  const [confirmedReading, setConfirmedReading] = useState<MorningReadingReceipt>();
  const scripture = confirmedReading ? readingFromReceipt(confirmedReading) : nextReading;
  const [expressMode, setExpressMode] = useState(() => searchParams.get("mode") === "express");
  const [guidedMode, setGuidedMode] = useState(() => {
    const mode = searchParams.get("mode");
    if (mode === "structured" || mode === "express") return false;
    return true;
  });
  const [stepIndex, setStepIndex] = useState(0);
  const [completedStepKeys, setCompletedStepKeys] = useState<string[]>([]);
  const [touches, setTouches] = useState<Record<string, GoalTouch>>({});
  const [foundation, setFoundation] = useState(emptyMorningFoundationSession);
  const [foundationEditing, setFoundationEditing] = useState(false);
  const [visionRecall, setVisionRecall] = useState("");
  const [storyRecall, setStoryRecall] = useState("");
  const [metricValues, setMetricValues] = useState<Record<string, string>>({});
  const [thanksgivingNow, setThanksgivingNow] = useState(() => emptyThanksgivingLists().now);
  const [thanksgivingNotYet, setThanksgivingNotYet] = useState(() => emptyThanksgivingLists().notYet);
  const [scriptureReflection, setScriptureReflection] = useState("");
  const [dailyAssignment, setDailyAssignmentState] = useState<DailyAssignment>(emptyDailyAssignment());
  const [surrender, setSurrender] = useState(
    letter?.surrender_prayer?.trim() || DEFAULT_SURRENDER_PRAYER,
  );
  const [covering, setCovering] = useState(DEFAULT_COVERING_PRAYER);
  const [saving, setSaving] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const navigationLock = useRef(false);
  const reducedMotion = useReducedMotion();
  const [journalEntryId, setJournalEntryId] = useState<string | null>(null);
  const restoredFormulaStep = useRef(false);
  const reviewLoaded = useRef(false);
  const hasGratitudeEdits = useRef(false);
  const pendingDraftRestore = useRef<MorningRitualDraft | null>(null);
  const draftRestored = useRef(false);

  const activeGoals = useMemo(() => goals.filter((g) => g.status === "active"), [goals]);
  const seed = livingHopeDaySeed();
  const manifestoItem = workbook?.manifesto[seed % Math.max(1, workbook?.manifesto.length ?? 1)];
  const manifestoIndex = workbook?.manifesto.length ? seed % workbook.manifesto.length : 0;
  const storySuggestedIndex = workbook?.stories.length ? seed % workbook.stories.length : 0;

  const [storySelectedIndex, setStorySelectedIndex] = useState<number | null>(null);
  const storyIndex = storySelectedIndex === -1 ? null :
    storySelectedIndex ??
    (workbook?.stories.length ? storySuggestedIndex : null);

  const steps = useMemo(
    () => quietMode ? quietSteps : buildRitualSteps(workbook, activeGoals, expressMode),
    [quietMode, workbook, activeGoals, expressMode],
  );
  const step = steps[stepIndex] ?? { kind: "done" as const };
  const currentGoal = step.kind === "goal" ? activeGoals.find((g) => g.id === step.goalId) : null;
  const goalIndex = step.kind === "goal" ? activeGoals.findIndex((g) => g.id === step.goalId) : 0;

  const formalName = formatFormalGreetingName(resolveProfileDisplayName(profile, user));
  const useGuidedUi = guidedMode && !expressMode;
  const formulaTimer = useMorningFormulaTimer(quietMode ? [] : steps, stepIndex);
  const resumeWorshipInterval = useRef(false);
  useEffect(() => { resumeWorshipInterval.current = false; }, [stepIndex]);
  const bread = useDailyBread(user?.id, !loading);
  const { draft: dailyBread, selection: dailyBreadSelection, setDraft: setDailyBreadDraft } = bread;

  const applyDraftRestore = useCallback((draft: MorningRitualDraft) => {
    pendingDraftRestore.current = draft;
    hasGratitudeEdits.current = Boolean(draft.thanksgivingNow.some(Boolean) || draft.thanksgivingNotYet.some(Boolean));
    setQuietMode(draft.quietMode ?? (draft.stepKey === "intro" && !draft.expressMode && draft.guidedMode));
    setConfirmedReading(draft.confirmedReading);
    setExpressMode(draft.expressMode);
    setGuidedMode(draft.guidedMode ?? true);
    setTouches(draft.touches);
    setFoundation(parseMorningFoundationSession(draft.foundation));
    setVisionRecall(draft.visionRecall);
    setStoryRecall(draft.storyRecall);
    setMetricValues(draft.metricValues);
    setThanksgivingNow(draft.thanksgivingNow);
    setThanksgivingNotYet(draft.thanksgivingNotYet);
    setScriptureReflection(draft.scriptureReflection);
    setDailyAssignmentState(draft.dailyAssignment);
    setDailyBreadDraft(draft.dailyBread ?? {});
    if (draft.surrender.trim()) setSurrender(draft.surrender);
    if (draft.covering.trim()) setCovering(draft.covering);
    setStorySelectedIndex(draft.storySelectedIndex);
  }, [setDailyBreadDraft]);

  const draftInput = useMemo(
    () => ({
      quietMode,
      confirmedReading,
      expressMode,
      guidedMode,
      stepIndex,
      completedStepKeys,
      steps,
      goalIndex,
      goalTotal: activeGoals.length,
      touches,
      foundation,
      visionRecall,
      storyRecall,
      metricValues,
      thanksgivingNow,
      thanksgivingNotYet,
      scriptureReflection,
      dailyAssignment,
      dailyBread,
      surrender,
      covering,
      storySelectedIndex,
    }),
    [
      quietMode,
      confirmedReading,
      expressMode,
      guidedMode,
      stepIndex,
      completedStepKeys,
      steps,
      goalIndex,
      activeGoals.length,
      touches,
      foundation,
      visionRecall,
      storyRecall,
      metricValues,
      thanksgivingNow,
      thanksgivingNotYet,
      scriptureReflection,
      dailyAssignment,
      dailyBread,
      surrender,
      covering,
      storySelectedIndex,
    ],
  );

  useMorningRitualDraftPersistence(user?.id, draftInput, {
    enabled: !busy && !wbBusy && step.kind !== "done" && !saving,
    onRestore: applyDraftRestore,
  });

  useEffect(() => {
    if (draftRestored.current || !pendingDraftRestore.current || !steps.length || busy || wbBusy) return;
    const pending = pendingDraftRestore.current;
    const restoreQuiet = pending.quietMode ?? (pending.stepKey === "intro" && !pending.expressMode && pending.guidedMode);
    if (restoreQuiet !== quietMode || pending.expressMode !== expressMode) return;
    if (restoredFormulaStep.current) {
      pendingDraftRestore.current = null;
      draftRestored.current = true;
      return;
    }
    const idx = resolveDraftStepIndex(pendingDraftRestore.current, steps);
    setCompletedStepKeys(pendingDraftRestore.current.completedStepKeys ?? steps.slice(0, idx).map(ritualStepKey));
    setStepIndex(idx);
    pendingDraftRestore.current = null;
    draftRestored.current = true;
  }, [steps, busy, wbBusy, quietMode, expressMode]);

  // A refresh after finishing has no local draft. Reuse the existing day's
  // answers before allowing edits, including fields only visible in the full routine.
  useEffect(() => {
    if (busy || wbBusy || reviewLoaded.current) return;
    reviewLoaded.current = true;
    if (draftRestored.current || pendingDraftRestore.current || !todayReview || todayReview.review_date !== sessionDate || todayReview.user_id !== user?.id) return;
    const notes = parseConnectionNotes(todayReview.connection_notes);
    const lists = parseThanksgivingLists(notes);
    setThanksgivingNow(lists.now);
    setThanksgivingNotYet(lists.notYet);
    if (notes.scripture_ref) setConfirmedReading({ reference: notes.scripture_ref });
    setScriptureReflection(notes.scripture_reflection ?? "");
    setDailyAssignmentState(notes.daily_assignment ?? emptyDailyAssignment());
    if (notes.daily_bread) setDailyBreadDraft({ selection: notes.daily_bread });
    if (notes.foundation) setFoundation(notes.foundation);
    if (notes.covering_note) setCovering(notes.covering_note);
    if (todayReview.surrender_note) setSurrender(todayReview.surrender_note);
    setStoryRecall(notes.story_recall ?? "");
    setStorySelectedIndex(notes.foundation?.sceneId === "ace" ? -1 : todayReview.story_index);
    setVisionRecall(todayReview.vision_recall ?? "");
    if (Array.isArray(todayReview.goal_touches)) {
      const saved = todayReview.goal_touches as unknown as GoalTouch[];
      setTouches(Object.fromEntries(saved.filter(t => t?.goal_id).map(t => [t.goal_id, t])));
    }
    setMetricValues(Object.fromEntries(Object.entries(todayReview.metric_values ?? {}).map(([key, value]) => [key, String(value)])));
  }, [busy, wbBusy, sessionDate, todayReview, user?.id, setDailyBreadDraft]);

  useEffect(() => {
    if (!workbook) return;
    setFoundation((previous) => initializeMorningFoundationSession(parseMorningFoundation(workbook.morning_foundation), previous));
  }, [workbook]);

  const selectedFoundationScene = storySelectedIndex === -1 ? { id: "ace", title: "ACE Is Working" }
    : workbook?.stories[storySelectedIndex ?? storySuggestedIndex];
  useEffect(() => {
    if ((step.kind !== "vision" && step.kind !== "story") || !selectedFoundationScene) return;
    setFoundation((previous) => previous.sceneId === selectedFoundationScene.id ? previous : {
      ...previous, sceneId: selectedFoundationScene.id, sceneTitle: selectedFoundationScene.title || "Untitled scene",
    });
  }, [step.kind, selectedFoundationScene?.id, selectedFoundationScene?.title]);

  useEffect(() => {
    if (!foundationEditing) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [foundationEditing]);

  const setDailyAssignment = useCallback((patch: Partial<DailyAssignment>) => {
    setDailyAssignmentState((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleExpressModeChange = useCallback((next: boolean) => {
    setExpressMode(next);
    if (next) setGuidedMode(false);
    setCompletedStepKeys([]);
    setStepIndex(0);
  }, []);

  const handleGuidedModeChange = useCallback((next: boolean) => {
    setGuidedMode(next);
    if (next && expressMode) {
      const currentKey = ritualStepKey(steps[stepIndex]);
      const full = buildRitualSteps(workbook, activeGoals, false);
      setStepIndex(Math.max(0, full.findIndex((item) => ritualStepKey(item) === currentKey)));
      setExpressMode(false);
    }
  }, [expressMode, steps, stepIndex, workbook, activeGoals]);

  const handleAddStory = useCallback(
    (text: string) => {
      if (!workbook) return;
      const { stories, newIndex } = appendWorkbookStory(workbook.stories, text);
      updateWorkbook({ stories });
      setStorySelectedIndex(newIndex);
      setStoryRecall("");
    },
    [workbook, updateWorkbook],
  );

  const handleUpdateStory = useCallback(
    (index: number, patch: Partial<import("@/lib/livingHope/workbookTypes").WorkbookStory>) => {
      if (!workbook?.stories[index]) return;
      const stories = workbook.stories.map((story, storyIndex) =>
        storyIndex === index ? { ...story, ...patch } : story,
      );
      updateWorkbook({ stories });
    },
    [workbook, updateWorkbook],
  );

  const handleDeleteStory = useCallback(
    (index: number) => {
      if (!workbook?.stories[index]) return;
      const stories = workbook.stories.filter((_, storyIndex) => storyIndex !== index);
      updateWorkbook({ stories });
      setStorySelectedIndex((selected) => {
        if (selected == null) return null;
        if (selected === index) return null;
        return selected > index ? selected - 1 : selected;
      });
      setStoryRecall("");
    },
    [workbook, updateWorkbook],
  );

  const setTouch = useCallback((goalId: string, patch: Partial<GoalTouch>) => {
    setTouches((prev) => ({
      ...prev,
      [goalId]: {
        goal_id: goalId,
        vivid_recall: prev[goalId]?.vivid_recall ?? "",
        obedience_step: prev[goalId]?.obedience_step ?? "",
        ...patch,
      },
    }));
  }, []);

  useEffect(() => {
    if (!workbook?.stories.length) return;
    setStorySelectedIndex((prev) => (prev == null ? storySuggestedIndex : prev));
  }, [workbook?.stories.length, storySuggestedIndex]);

  useEffect(() => {
    setStepIndex((i) => clampRitualStepIndex(i, steps));
  }, [steps]);

  const thanksgivingSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (step.kind === "scripture" && !confirmedReading && !scriptureBusy && !scriptureError) {
      void ensureScripture().catch(() => toast({ title: "Couldn’t load the reading. You can still use your Bible." }));
    }
  }, [step.kind, ensureScripture, confirmedReading, scriptureBusy, scriptureError]);

  useEffect(() => {
    if (step.kind === "worship" || step.kind === "thanksgiving" || step.kind === "prayer") {
      void ensureConversationEntry();
    }
  }, [step.kind, ensureConversationEntry]);

  useEffect(() => {
    if ((step.kind === "worship" || step.kind === "prayer") && conversationEntryId) {
      void refreshConversationPreview(conversationEntryId);
    }
  }, [step.kind, conversationEntryId, refreshConversationPreview]);

  useEffect(() => {
    if (step.kind !== "thanksgiving" || !hasGratitudeEdits.current) return;
    if (thanksgivingSaveTimer.current) clearTimeout(thanksgivingSaveTimer.current);
    thanksgivingSaveTimer.current = setTimeout(() => {
      thanksgivingSaveTimer.current = null;
      void syncThanksgivingToJournal({ now: thanksgivingNow, notYet: thanksgivingNotYet });
    }, 700);
    return () => {
      if (thanksgivingSaveTimer.current) clearTimeout(thanksgivingSaveTimer.current);
    };
  }, [step.kind, thanksgivingNow, thanksgivingNotYet, syncThanksgivingToJournal]);

  useEffect(() => {
    if (restoredFormulaStep.current || busy || wbBusy || !steps.length || (pendingDraftRestore.current && !draftRestored.current)) return;
    const stepParam = searchParams.get("step");
    if (stepParam !== "scripture" && stepParam !== "conversation" && stepParam !== "worship") return;
    const kind =
      stepParam === "conversation" ? "prayer" : stepParam === "worship" ? "worship" : "scripture";
    const idx = steps.findIndex((s) => s.kind === kind);
    if (idx >= 0) {
      setStepIndex(idx);
      restoredFormulaStep.current = true;
    }
  }, [searchParams, steps, busy, wbBusy]);

  const setThanksgivingNowItem = useCallback((index: number, value: string) => {
    hasGratitudeEdits.current = true;
    setThanksgivingNow((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  }, []);

  const setThanksgivingNotYetItem = useCallback((index: number, value: string) => {
    hasGratitudeEdits.current = true;
    setThanksgivingNotYet((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  }, []);

  useEffect(() => {
    if (letter?.surrender_prayer?.trim() && surrender === DEFAULT_SURRENDER_PRAYER) {
      setSurrender(letter.surrender_prayer);
    }
  }, [letter?.surrender_prayer, surrender]);

  const connectionNotes = useMemo((): MorningConnectionNotes => {
    const base = emptyConnectionNotes();
    const thanksgiving = compactThanksgivingLists({ now: thanksgivingNow, notYet: thanksgivingNotYet });
    return {
      ...base,
      ...thanksgiving,
      conversation_entry_id: conversationEntryId ?? undefined,
      prayer_note: conversationPreview?.excerpt || undefined,
      scripture_ref: confirmedReading?.reference,
      scripture_reflection: scriptureReflection.trim() || undefined,
      story_recall: storyRecall.trim() || undefined,
      covering_note: quietMode && covering === DEFAULT_COVERING_PRAYER ? undefined : covering.trim() || undefined,
      daily_assignment: dailyAssignment,
      daily_bread: dailyBreadSelection ?? undefined,
      foundation,
    };
  }, [
    thanksgivingNow,
    thanksgivingNotYet,
    conversationEntryId,
    conversationPreview?.excerpt,
    confirmedReading,
    quietMode,
    scriptureReflection,
    dailyAssignment,
    dailyBreadSelection,
    foundation,
    storyRecall,
    covering,
  ]);

  const finish = useCallback(async () => {
    if (!user?.id) return;
    setSaving(true);
    try {
      await flushWorkbook();
      const sharedEntryId = await ensureConversationEntry();
      if (sharedEntryId) await flushMorningInlineJournals(user.id, sharedEntryId);
      if (sharedEntryId && peekJournalDocument(user.id, sharedEntryId)) {
        const flushed = await flushJournalDocument(user.id, sharedEntryId);
        if (!flushed.ok) throw new Error("Your journal still needs to finish saving. Your morning draft has been kept.");
      }
      if (!sharedEntryId) throw new Error("Today's journal is unavailable. Your morning draft has been kept.");
      if (hasGratitudeEdits.current) await syncThanksgivingToJournal({ now: thanksgivingNow, notYet: thanksgivingNotYet }).then((id) => {
        if (!id) throw new Error("Thanksgiving could not be saved. Your morning draft has been kept.");
      });
      const savedSurrender = quietMode && surrender === DEFAULT_SURRENDER_PRAYER ? "" : surrender;
      const goal_touches = quietMode ? Object.values(touches) : activeGoals.map((g) => touches[g.id] ?? {
        goal_id: g.id,
        vivid_recall: g.vivid_detail ?? "",
        obedience_step: "",
      });

      let worshipNote: string | undefined;
      if (conversationEntryId) {
        const { data } = await supabase
          .from("journal_entries")
          .select("body")
          .eq("id", conversationEntryId)
          .eq("user_id", user.id)
          .maybeSingle();
        worshipNote = data?.body ? extractWorshipNote(String(data.body)) : undefined;
      }

      const finalConnectionNotes: MorningConnectionNotes = {
        ...connectionNotes,
        conversation_entry_id: sharedEntryId,
        worship_note: worshipNote,
      };

      const review = await saveMorningReview(user.id, {
        surrender_note: savedSurrender,
        goal_touches,
        vision_recall: visionRecall,
        story_index: storyIndex ?? undefined,
        manifesto_index: quietMode ? todayReview?.manifesto_index ?? undefined : manifestoIndex,
        routine_checks: todayReview?.routine_checks as Record<string, boolean> | undefined,
        metric_values: Object.fromEntries(
          Object.entries(metricValues).map(([k, v]) => [k, Number.isNaN(Number(v)) ? v : Number(v)]),
        ),
        connection_notes: finalConnectionNotes,
      });
      const synced = await syncMorningReviewToJournal(user.id, {
        reviewDate: defaultMorningReviewDate(),
        surrenderNote: savedSurrender,
        visionRecall,
        goalTouches: goal_touches,
        manifestoIndex: quietMode ? todayReview?.manifesto_index : manifestoIndex,
        storyIndex,
        metricValues,
        connectionNotes: finalConnectionNotes,
        workbook: workbook ?? null,
        goals: activeGoals,
        reviewId: review.id,
      });
      if (!synced?.entryId) throw new Error("Your morning summary was not saved. Your draft has been kept.");
      setJournalEntryId(synced.entryId);
      setTodayReview(review);
      void completeDailyAlignmentHabit(user.id, localDateISO()).catch(() => undefined);
      clearMorningRitualDraftForUser(user.id);
      clearMorningScriptureTimer();
      clearMorningFormulaTimer();
      toast({
        title: "Morning review complete",
        description: isLocalModeNotified()
          ? "Saved on this device. Apply Living Hope migrations to sync to the cloud."
          : "Saved to your journal and mind map.",
      });
      setStepIndex(steps.length - 1);
    } catch (e) {
      toast({
        title: "Couldn't save review",
        description: formatSupabaseError(e),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }, [
    user?.id,
    todayReview,
    quietMode,
    flushWorkbook,
    activeGoals,
    touches,
    surrender,
    visionRecall,
    storyIndex,
    manifestoIndex,
    metricValues,
    connectionNotes,
    conversationEntryId,
    setTodayReview,
    steps.length,
    workbook,
    ensureConversationEntry,
    syncThanksgivingToJournal,
    thanksgivingNow,
    thanksgivingNotYet,
  ]);

  const goToNextStep = useCallback(async (destination = stepIndex + 1, deferReading = false) => {
    if (navigationLock.current || saving || foundationEditing) return;
    if (sessionDate !== localDateISO()) {
      toast({ title: "A new day has started. Reopen Morning Formula to begin today’s journal." });
      return;
    }
    navigationLock.current = true; setAdvancing(true);
    try {
      await flushWorkbook();
      const nextAction = (quietMode && dailyBreadSelection?.action.trim()) || foundation.action.trim();
      if (nextAction && (quietMode ? steps[destination]?.kind === "assignment" : step.kind === "story")) {
        setDailyAssignmentState(previous => ({ ...previous, mustDo: carryMorningAction(previous.mustDo, nextAction) }));
      }
      if (user?.id && conversationEntryId) await flushMorningInlineJournals(user.id, conversationEntryId);
      if (user?.id && conversationEntryId && peekJournalDocument(user.id, conversationEntryId)) {
        const flushed = await flushJournalDocument(user.id, conversationEntryId);
        if (!flushed.ok) throw new Error("Your journal has not finished saving. Stay here and try again; your draft is kept.");
      }
      if (steps[destination]?.kind === "done") await finish();
      else {
        if (step.kind === "thanksgiving" && hasGratitudeEdits.current) {
          if (thanksgivingSaveTimer.current) { clearTimeout(thanksgivingSaveTimer.current); thanksgivingSaveTimer.current = null; }
          const id = await syncThanksgivingToJournal({ now: thanksgivingNow, notYet: thanksgivingNotYet });
          if (!id) throw new Error("Your gratitude could not be saved. Your draft is kept; please try again.");
        }
        if (step.kind === "scripture" && scripture && !confirmedReading && !deferReading) {
          if (scripture.source === "reading-plan") await completeCurrentPlanDay();
          setConfirmedReading(confirmReading(scripture));
        }
        if (destination === stepIndex + 1 && !deferReading) {
          setCompletedStepKeys(previous => [...new Set([...previous, ritualStepKey(step)])]);
        }
        setStepIndex(destination);
      }
    } catch (cause) { toast({ title: "Your morning is still here", description: formatSupabaseError(cause), variant: "destructive" }); }
    finally { navigationLock.current = false; setAdvancing(false); }
  }, [sessionDate, saving, foundationEditing, flushWorkbook, foundation.action, user?.id, conversationEntryId, stepIndex, steps, finish, step.kind, scripture, confirmedReading, quietMode, dailyBreadSelection, completeCurrentPlanDay, syncThanksgivingToJournal, thanksgivingNow, thanksgivingNotYet]);

  const changeRoutine = (simple: boolean) => {
    const full = buildRitualSteps(workbook, activeGoals, false);
    setStepIndex(simple ? quietStepIndex(step) : Math.max(0, full.findIndex(item => item.kind === step.kind)));
    setQuietMode(simple);
    setGuidedMode(true);
    setExpressMode(false);
  };
  const quietActive = quietMode && step.kind !== "done";
  const nextLabel = step.kind === "scripture" && scripture && !confirmedReading ? "I’ve read it"
    : step.kind === "assignment" ? (dailyAssignment.mustDo.trim() ? "Save and finish" : "Finish without a task") : undefined;
  if (loading) return null;
  if (!user) return <Navigate to="/auth" replace />;

  const loadingAll = busy || wbBusy;
  const canGoBack = step.kind !== "done" && stepIndex > 0;

  return (
    <MorningFoundationContext.Provider value={workbook ? {
      workbook, day: foundation, onEditingChange: setFoundationEditing,
      worshipRemainingMs: formulaTimer.stepRemainingMs, sessionPaused: formulaTimer.paused, soundCuesEnabled: formulaTimer.soundCuesEnabled, onAddWorshipTime: formulaTimer.addFiveMinutes,
      selectedSceneId: selectedFoundationScene?.id ?? "",
      onDayChange: (patch: Partial<MorningFoundationSession>) => setFoundation((previous) => ({ ...previous, ...patch })),
      onSaveSettings: async (settings) => {
        await saveWorkbook({ morning_foundation: settings });
        setFoundation((previous) => ({ ...previous, ...settings, initialized: true,
          question: previous.answer.trim() ? previous.question : settings.question }));
      },
      onSaveMemories: async (memories) => { await saveWorkbook({ morning_memories: memories }); },
      onSelectScene: (id) => {
        const index = workbook.stories.findIndex((story) => story.id === id);
        if (index < 0) return;
        setStorySelectedIndex(index);
        setFoundation((previous) => ({ ...previous, sceneId: id, sceneTitle: workbook.stories[index].title || "Untitled scene" }));
      },
    } : null}>
    <LivingHopeChrome
      session
      stepKey={`${ritualStepKey(step)}:${busy || wbBusy}`}
      className={quietActive ? "quiet-morning" : undefined}
      title={quietActive ? ritualStepLabel(step) : "Morning formula"}
      hero={!quietMode && !loadingAll && step.kind !== "done" ? <MorningSessionHero
        steps={steps} stepIndex={stepIndex} completedStepKeys={completedStepKeys} goalTotal={activeGoals.length}
        onStepIndexChange={setStepIndex} disabled={saving || advancing || foundationEditing}
        title={step.kind === "intro" ? "Make room for your morning." : ritualStepSubtitle(step, goalIndex, activeGoals.length)}
        subtitle={step.kind === "worship" ? "Put on your worship music. Take a breath and turn your attention to God." : undefined}
      /> : undefined}
      footer={!loadingAll && step.kind !== "done" ? <MorningSessionFooter steps={steps} stepIndex={stepIndex} saving={saving || advancing} blocked={foundationEditing}
        label={quietActive ? nextLabel : undefined}
        onBack={() => quietActive ? void goToNextStep(stepIndex - 1, true) : setStepIndex(i => Math.max(0, i - 1))}
        onContinue={() => void goToNextStep(stepIndex + 1, step.kind === "scripture" && !scripture)} /> : undefined}
      right={quietActive ? <QuietOptions index={stepIndex} disabled={loadingAll || saving || advancing || foundationEditing}
        onGo={index => void goToNextStep(index, true)} onClassic={() => changeRoutine(false)} /> :
        <MorningFormulaSessionTimer
          durationMin={formulaTimer.durationMin}
          onDurationChange={formulaTimer.setDurationMin}
          stepRemainingMs={formulaTimer.stepRemainingMs}
          sessionRemainingMs={formulaTimer.sessionRemainingMs}
          stepExpired={formulaTimer.stepExpired}
          visible={formulaTimer.showTimer}
          paused={formulaTimer.paused}
          onPause={() => {
            formulaTimer.pause();
            const timer = foundation.worshipPrayer;
            resumeWorshipInterval.current = step.kind === "worship" && timer?.startedAt != null;
            if (resumeWorshipInterval.current && timer) setFoundation(previous => ({ ...previous, worshipPrayer: pauseWorshipPrayer(timer) }));
          }}
          onResume={() => {
            formulaTimer.resume();
            if (step.kind === "worship" && resumeWorshipInterval.current) setFoundation(previous => previous.worshipPrayer ? ({ ...previous, worshipPrayer: startWorshipPrayer(previous.worshipPrayer, formulaTimer.stepRemainingMs) }) : previous);
            resumeWorshipInterval.current = false;
          }}
          onAddTime={formulaTimer.addFiveMinutes}
          soundCuesEnabled={formulaTimer.soundCuesEnabled}
          onSoundCuesEnabledChange={formulaTimer.setSoundCuesEnabled}
        />
      }
    >
      {loadingAll ? (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className={cn("w-6 h-6 animate-spin", lh.spinner)} />
        </div>
      ) : (
        <div className={cn("flex-1 flex flex-col", !quietActive && "py-3")}>
          {quietActive && <QuietProgress index={stepIndex} />}
          {!quietMode && step.kind === "thanksgiving" && <details className="mb-4 text-sm text-muted-foreground"><summary className="min-h-11 cursor-pointer py-3">Need more time?</summary><Button type="button" variant="ghost" className="min-h-11" onClick={formulaTimer.addFiveMinutes}>Add 5 minutes for thanks</Button></details>}
          <AnimatePresence mode={quietMode ? "sync" : "wait"}>
            <motion.div
              key={`${quietMode}-${expressMode}-${stepIndex}`}
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducedMotion || quietMode ? undefined : { opacity: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.15 }}
              className="flex-1 flex flex-col"
            >
              {!quietMode && step.kind === "prayer" && <MorningDailyBread userId={user.id} bread={bread} />}
              {step.kind === "done" ? <MorningSessionComplete key={`${user.id}:${journalEntryId}`} userId={user.id} entryId={journalEntryId}
                reference={confirmedReading?.reference} reflection={scriptureReflection} assignment={dailyAssignment}>
                  {!quietMode && <DailyBreadToday userId={user.id} bread={bread} />}
                </MorningSessionComplete> : useGuidedUi ? (
                <MorningExperience
                  quiet={quietMode ? { userId: user.id, bread, confirmed: Boolean(confirmedReading), onDefer: () => void goToNextStep(stepIndex + 1, true) } : undefined}
                  step={step}
                  formalName={formalName}
                  letter={letter}
                  workbook={workbook}
                  manifestoItem={manifestoItem}
                  storySuggestedIndex={storySuggestedIndex}
                  storySelectedIndex={storySelectedIndex}
                  onStorySelectedIndexChange={setStorySelectedIndex}
                  onAddStory={handleAddStory}
                  onUpdateStory={handleUpdateStory}
                  onDeleteStory={handleDeleteStory}
                  storyRecall={storyRecall}
                  setStoryRecall={setStoryRecall}
                  currentGoal={currentGoal}
                  goals={activeGoals}
                  touches={touches}
                  setTouch={setTouch}
                  visionRecall={visionRecall}
                  setVisionRecall={setVisionRecall}
                  metricValues={metricValues}
                  setMetricValues={setMetricValues}
                  thanksgivingNow={thanksgivingNow}
                  thanksgivingNotYet={thanksgivingNotYet}
                  onThanksgivingNowChange={setThanksgivingNowItem}
                  onThanksgivingNotYetChange={setThanksgivingNotYetItem}
                  conversationEntryId={conversationEntryId}
                  conversationPreview={conversationPreview}
                  conversationBusy={conversationBusy}
                  conversationError={conversationError}
                  ensureConversationEntry={ensureConversationEntry}
                  scriptureReflection={quietMode && step.kind === "prayer" && !confirmedReading ? "" : scriptureReflection}
                  setScriptureReflection={setScriptureReflection}
                  dailyAssignment={dailyAssignment}
                  setDailyAssignment={setDailyAssignment}
                  surrender={surrender}
                  setSurrender={setSurrender}
                  covering={covering}
                  setCovering={setCovering}
                  scripture={quietMode && step.kind === "prayer" && !confirmedReading ? null : scripture}
                  scriptureBusy={scriptureBusy}
                  scriptureError={scriptureError}
                  onGenerateScripture={() => void generateDaily()}
                  journalEntryId={journalEntryId}
                  worshipPlaylistUrl={workbook?.worship_playlist_url ?? ""}
                  worshipPlaylistHistory={workbook?.worship_music_history ?? []}
                  onWorshipMusicChange={({ url, history }) =>
                    updateWorkbook({ worship_playlist_url: url, worship_music_history: history })
                  }
                  onSwitchToStructured={() => handleGuidedModeChange(false)}
                  canGoBack={canGoBack}
                  onGoBack={() => setStepIndex((i) => Math.max(0, i - 1))}
                  onContinue={goToNextStep}
                  saving={saving}
                  isLastStep={stepIndex === steps.length - 2}
                  stepBudgetMs={formulaTimer.stepBudgetMs}
                  stepRemainingMs={formulaTimer.stepRemainingMs}
                  stepExpired={formulaTimer.stepExpired}
                  durationMin={formulaTimer.durationMin}
                  onDurationChange={formulaTimer.setDurationMin}
                  prayerRecordings={workbook?.prayer_recordings ?? {}}
                  onDayAheadPrayerChange={(value) => updateWorkbook({ day_ahead_prayer: value })}
                  onPrayerRecordingChange={(key, path) =>
                    updateWorkbook({
                      prayer_recordings: {
                        ...(workbook?.prayer_recordings ?? {}),
                        [key]: path || undefined,
                      },
                    })
                  }
                />
              ) : (
                <MorningRitualStepPanels
                  step={step}
                  letter={letter}
                  workbook={workbook}
                  manifestoItem={manifestoItem}
                  storySuggestedIndex={storySuggestedIndex}
                  storySelectedIndex={storySelectedIndex}
                  onStorySelectedIndexChange={setStorySelectedIndex}
                  onAddStory={handleAddStory}
                  onUpdateStory={handleUpdateStory}
                  onDeleteStory={handleDeleteStory}
                  storyRecall={storyRecall}
                  setStoryRecall={setStoryRecall}
                  currentGoal={currentGoal}
                  goals={activeGoals}
                  touches={touches}
                  setTouch={setTouch}
                  visionRecall={visionRecall}
                  setVisionRecall={setVisionRecall}
                  metricValues={metricValues}
                  setMetricValues={setMetricValues}
                  thanksgivingNow={thanksgivingNow}
                  thanksgivingNotYet={thanksgivingNotYet}
                  onThanksgivingNowChange={setThanksgivingNowItem}
                  onThanksgivingNotYetChange={setThanksgivingNotYetItem}
                  conversationEntryId={conversationEntryId}
                  conversationPreview={conversationPreview}
                  conversationBusy={conversationBusy}
                  conversationError={conversationError}
                  scriptureReflection={scriptureReflection}
                  setScriptureReflection={setScriptureReflection}
                  dailyAssignment={dailyAssignment}
                  setDailyAssignment={setDailyAssignment}
                  surrender={surrender}
                  setSurrender={setSurrender}
                  covering={covering}
                  setCovering={setCovering}
                  scripture={scripture}
                  scriptureBusy={scriptureBusy}
                  scriptureError={scriptureError}
                  onGenerateScripture={() => void generateDaily()}
                  journalEntryId={journalEntryId}
                  worshipPlaylistUrl={workbook?.worship_playlist_url ?? ""}
                  worshipPlaylistHistory={workbook?.worship_music_history ?? []}
                  onWorshipMusicChange={({ url, history }) =>
                    updateWorkbook({ worship_playlist_url: url, worship_music_history: history })
                  }
                  expressMode={expressMode}
                  onExpressModeChange={handleExpressModeChange}
                  guidedMode={guidedMode}
                  onGuidedModeChange={handleGuidedModeChange}
                  durationMin={formulaTimer.durationMin}
                  onDurationChange={formulaTimer.setDurationMin}
                  prayerRecordings={workbook?.prayer_recordings ?? {}}
                  onDayAheadPrayerChange={(value) => updateWorkbook({ day_ahead_prayer: value })}
                  onPrayerRecordingChange={(key, path) =>
                    updateWorkbook({
                      prayer_recordings: {
                        ...(workbook?.prayer_recordings ?? {}),
                        [key]: path || undefined,
                      },
                    })
                  }
                />
              )}
              {!quietMode && step.kind === "assignment" && <DailyBreadToday userId={user.id} bread={bread} />}
            </motion.div>
          </AnimatePresence>

          {!quietMode && step.kind !== "done" ? (
            <details className="mt-7 border-t border-border/40 pt-2 text-sm text-muted-foreground">
              <summary className="min-h-11 cursor-pointer py-3">Session options</summary>
              <Button type="button" variant="ghost" className="min-h-11" disabled={saving || advancing || foundationEditing} onClick={() => changeRoutine(true)}>Use the six-step morning</Button>
              {step.kind === "intro" && <Button type="button" variant="ghost" className="min-h-11" aria-pressed={expressMode} disabled={foundationEditing} onClick={() => handleExpressModeChange(!expressMode)}>{expressMode ? "Express morning selected" : "Use express morning"}</Button>}
              <Button type="button" variant="ghost" className="min-h-11" disabled={saving || advancing || foundationEditing} onClick={() => handleGuidedModeChange(!useGuidedUi)}>{useGuidedUi ? "Use structured view" : "Use guided view"}</Button>
            </details>
          ) : step.kind === "done" ? (
            <Button
              className={cn(lh.btnDone, "mt-6")}
              onClick={() => {
                void load();
                navigate("/living-hope");
              }}
            >
              Back to Morning formula
            </Button>
          ) : null}
        </div>
      )}
    </LivingHopeChrome>
    </MorningFoundationContext.Provider>
  );
}
