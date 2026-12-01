import { localDateISO } from "@/lib/lifePriorities";
import { ritualStepKey, type RitualStep } from "@/lib/livingHope/morningRitual";

export type SessionDurationMin = 15 | 30 | 45 | 60;

export const SESSION_DURATION_OPTIONS: readonly SessionDurationMin[] = [15, 30, 45, 60];
export const DEFAULT_SESSION_DURATION_MIN: SessionDurationMin = 60;

const STORAGE_KEY = "yb_morning_formula_timer_v1";
const MIN_STEP_MS = 45 * 1000;

/** Relative pacing weights — worship & scripture get more room. */
export const STEP_TIME_WEIGHTS: Partial<Record<RitualStep["kind"], number>> = {
  intro: 0,
  done: 0,
  worship: 5,
  thanksgiving: 6,
  scripture: 5,
  prayer: 3,
  manifesto: 2,
  vision: 3,
  story: 3,
  surrender: 4,
  covering: 3,
  assignment: 2,
  goal: 2,
  metrics: 2,
};

export interface FormulaTimerPersistedState {
  reviewDate: string;
  durationMin: SessionDurationMin;
  stepKey: string | null;
  stepStartedAt: string | null;
  stepExtraMs?: number;
  pausedAt?: number | null;
}

function defaultPersistedState(): FormulaTimerPersistedState {
  return {
    reviewDate: localDateISO(),
    durationMin: DEFAULT_SESSION_DURATION_MIN,
    stepKey: null,
    stepStartedAt: null,
  };
}

function readPersistedState(): FormulaTimerPersistedState {
  if (typeof window === "undefined") return defaultPersistedState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultPersistedState();
    const parsed = JSON.parse(raw) as FormulaTimerPersistedState;
    if (parsed.reviewDate !== localDateISO()) return defaultPersistedState();
    const durationMin = SESSION_DURATION_OPTIONS.includes(parsed.durationMin as SessionDurationMin)
      ? (parsed.durationMin as SessionDurationMin)
      : DEFAULT_SESSION_DURATION_MIN;
    return {
      reviewDate: parsed.reviewDate,
      durationMin,
      stepKey: parsed.stepKey ?? null,
      stepStartedAt: parsed.stepStartedAt ?? null,
      pausedAt: typeof parsed.pausedAt === "number" && Number.isFinite(parsed.pausedAt) && parsed.pausedAt > 0 ? parsed.pausedAt : null,
      stepExtraMs: typeof parsed.stepExtraMs === "number" && Number.isFinite(parsed.stepExtraMs) ? Math.max(0, parsed.stepExtraMs) : 0,
    };
  } catch {
    return defaultPersistedState();
  }
}

function writePersistedState(state: FormulaTimerPersistedState): void {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* Pacing still works in memory. */ }
}

export function getSessionDurationMin(): SessionDurationMin {
  return readPersistedState().durationMin;
}

export function setSessionDurationMin(durationMin: SessionDurationMin, preserveStep = false): void {
  const state = readPersistedState();
  writePersistedState(preserveStep ? { ...state, durationMin } : { ...state, durationMin, stepKey: null, stepStartedAt: null, stepExtraMs: 0, pausedAt: null });
}

export function clearMorningFormulaTimer(): void {
  writePersistedState(defaultPersistedState());
}

export function stepTimeWeight(step: RitualStep): number {
  return STEP_TIME_WEIGHTS[step.kind] ?? 2;
}

/** Budget ms per step key for today's session length. */
export function buildStepDurationMap(
  steps: RitualStep[],
  totalMinutes: SessionDurationMin,
): Record<string, number> {
  const timedSteps = steps.filter((s) => s.kind !== "intro" && s.kind !== "done");
  if (!timedSteps.length) return {};

  const totalMs = totalMinutes * 60 * 1000;
  const totalWeight = timedSteps.reduce((sum, step) => sum + stepTimeWeight(step), 0);
  if (totalWeight <= 0) return {};

  // Give every step a floor without ever letting minimums make the
  // allocated step budgets exceed the chosen session length.
  const floorMs = Math.min(MIN_STEP_MS, Math.floor(totalMs / timedSteps.length));
  const reservedMs = floorMs * timedSteps.length;
  const weightedMs = Math.max(0, totalMs - reservedMs);

  const map: Record<string, number> = {};
  let allocated = 0;

  timedSteps.forEach((step, index) => {
    const key = ritualStepKey(step);
    if (index === timedSteps.length - 1) {
      map[key] = Math.max(0, totalMs - allocated);
      return;
    }
    const weight = stepTimeWeight(step);
    const ms = floorMs + Math.round((weight / totalWeight) * weightedMs);
    map[key] = ms;
    allocated += ms;
  });

  return map;
}

export function formatFormulaCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.ceil(msRemaining / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, "0")}`;
}

function elapsedSince(iso: string | null, now = Date.now()): number {
  if (!iso) return 0;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return 0;
  return Math.max(0, now - t);
}

export interface FormulaTimerSnapshot {
  durationMin: SessionDurationMin;
  stepKey: string | null;
  stepBudgetMs: number;
  stepRemainingMs: number;
  stepExpired: boolean;
  sessionRemainingMs: number;
}

export function computeFormulaTimerSnapshot(
  steps: RitualStep[],
  stepIndex: number,
  durationMin: SessionDurationMin,
  stepStartedAt: string | null,
  activeStepKey: string | null,
  stepExtraMs = 0,
  pausedAt: number | null = null,
): FormulaTimerSnapshot {
  const budgets = buildStepDurationMap(steps, durationMin);
  const step = steps[stepIndex];
  const stepKey = step ? ritualStepKey(step) : null;
  const stepBudgetMs = stepKey ? (budgets[stepKey] ?? 0) + (stepKey === activeStepKey ? Math.max(0, stepExtraMs) : 0) : 0;
  const elapsedMs = stepKey && stepKey === activeStepKey ? elapsedSince(stepStartedAt, pausedAt ?? Date.now()) : 0;
  const stepRemainingMs = Math.max(0, stepBudgetMs - elapsedMs);

  let sessionRemainingMs = stepRemainingMs;
  for (let i = stepIndex + 1; i < steps.length; i += 1) {
    const future = steps[i];
    if (!future || future.kind === "done") continue;
    sessionRemainingMs += budgets[ritualStepKey(future)] ?? 0;
  }

  return {
    durationMin,
    stepKey,
    stepBudgetMs,
    stepRemainingMs,
    stepExpired: stepBudgetMs > 0 && stepRemainingMs <= 0,
    sessionRemainingMs,
  };
}

export function beginFormulaStepTimer(stepKey: string): string {
  const now = new Date().toISOString();
  const state = readPersistedState();
  writePersistedState({ ...state, stepKey, stepStartedAt: now, stepExtraMs: 0, pausedAt: null });
  return now;
}

export function loadFormulaStepTimer(): Pick<FormulaTimerPersistedState, "stepKey" | "stepStartedAt" | "stepExtraMs" | "pausedAt"> {
  const { stepKey, stepStartedAt, stepExtraMs, pausedAt } = readPersistedState();
  return { stepKey, stepStartedAt, stepExtraMs, pausedAt };
}

export function isTimedRitualStep(step: RitualStep): boolean {
  return step.kind !== "intro" && step.kind !== "done";
}

export function extendFormulaStepTimer(stepKey: string, additionalMs: number): number {
  const state = readPersistedState();
  const current = state.stepKey === stepKey ? state.stepExtraMs ?? 0 : 0;
  if (state.stepKey !== stepKey) return 0;
  const extra = current + (Number.isFinite(additionalMs) ? Math.max(0, additionalMs) : 0);
  writePersistedState({ ...state, stepExtraMs: extra });
  return extra;
}

/** Persist the pause instant; on resume shift the start by the exact paused duration. */
export function pauseFormulaStepTimer(stepKey: string, now = Date.now()): number | null {
  const state = readPersistedState();
  if (state.stepKey !== stepKey || !state.stepStartedAt) return null;
  const pausedAt = state.pausedAt ?? now;
  writePersistedState({ ...state, pausedAt });
  return pausedAt;
}
export function resumeFormulaStepTimer(stepKey: string, now = Date.now()): string | null {
  const state = readPersistedState();
  if (state.stepKey !== stepKey || !state.stepStartedAt) return null;
  const start = Date.parse(state.stepStartedAt);
  if (!Number.isFinite(start)) return null;
  const shifted = new Date(start + (state.pausedAt == null ? 0 : Math.max(0, now - state.pausedAt))).toISOString();
  writePersistedState({ ...state, stepStartedAt: shifted, pausedAt: null });
  return shifted;
}
