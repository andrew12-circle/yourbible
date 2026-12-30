import type { MorningScripture } from "@/hooks/useMorningScripture";
import { getReadingPlan } from "@/data/readingPlans";
import { readerPath } from "@/lib/bible/reference";
import { ritualStepKey, type RitualStep } from "./morningRitual";

export const quietSteps: RitualStep[] = [
  { kind: "worship" }, { kind: "thanksgiving" }, { kind: "scripture" },
  { kind: "prayer" }, { kind: "story" }, { kind: "assignment" }, { kind: "done" },
];

export function quietStepIndex(step: RitualStep) {
  const match = quietSteps.findIndex(item => ritualStepKey(item) === ritualStepKey(step));
  if (match >= 0) return match;
  if (step.kind === "intro") return 0;
  if (step.kind === "vision") return 4;
  if (step.kind === "metrics" || step.kind === "goal") return 5;
  return 3;
}

// Keep just the identity of the reading. Completing a plan day immediately
// advances the reading hook, but the journal should describe what was read.
export type MorningReadingReceipt = { reference: string; planId?: string; day?: number };

export function confirmReading(reading: MorningScripture): MorningReadingReceipt {
  return { reference: reading.reference, planId: reading.planDay?.plan.id, day: reading.planDay?.dayIndex };
}

export function readingFromReceipt(receipt: MorningReadingReceipt): MorningScripture {
  const { reference, planId, day } = receipt;
  const plan = planId && getReadingPlan(planId);
  const part = plan && plan.schedule.find(item => item.day === day);
  if (plan && part) {
    const first = part.readings[0];
    return {
      source: "reading-plan", reference, planTitle: plan.title,
      readerHref: first ? `/read/${first.book}/${first.chapter}` : readerPath(reference),
      planDay: { plan, dayIndex: part.day, dayTitle: part.title, readings: part.readings, referenceLabel: reference },
    };
  }
  return { source: "daily", reference, readerHref: readerPath(reference) };
}
