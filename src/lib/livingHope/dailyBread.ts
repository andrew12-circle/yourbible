import type { PrayerRequestRow } from "@/lib/prayer/types";

export interface DailyBreadSnapshot {
  requestId: string;
  requestTitle: string;
  scriptureRefs: string[];
  prayer: string;
  action: string;
}

export interface DailyBreadDraft {
  // undefined resumes a saved request, null records an intentional clear.
  selection?: DailyBreadSnapshot | null;
  update?: { id: string; requestId: string; text: string };
}

export const DAILY_BREAD_SCRIPTURE = "Matthew 6:9–13";

export function startDailyBread(request: PrayerRequestRow): DailyBreadSnapshot {
  const refs = [...new Set(request.scripture_refs.map(({ ref }) => ref.trim()).filter(Boolean))];
  return {
    requestId: request.id,
    requestTitle: request.title,
    scriptureRefs: refs.length ? refs : [DAILY_BREAD_SCRIPTURE],
    prayer: request.prayer_text,
    action: "",
  };
}

export function parseDailyBreadSnapshot(value: unknown): DailyBreadSnapshot | undefined {
  if (!value || typeof value !== "object") return undefined;
  const row = value as Partial<DailyBreadSnapshot>;
  if (typeof row.requestId !== "string" || !row.requestId.trim()
    || typeof row.requestTitle !== "string") return undefined;
  return {
    requestId: row.requestId,
    requestTitle: row.requestTitle,
    scriptureRefs: Array.isArray(row.scriptureRefs)
      ? row.scriptureRefs.filter((ref): ref is string => typeof ref === "string" && Boolean(ref.trim()))
      : [],
    prayer: typeof row.prayer === "string" ? row.prayer : "",
    action: typeof row.action === "string" ? row.action : "",
  };
}

export function resumeDailyBread(
  saved: { reviewDate: string; snapshot: DailyBreadSnapshot },
  request: PrayerRequestRow,
  today: string,
): DailyBreadSnapshot | undefined {
  if (saved.snapshot.requestId !== request.id) return undefined;
  if (saved.reviewDate === today) return saved.snapshot;
  if (request.status !== "waiting" && request.status !== "partial") return undefined;
  return { ...startDailyBread(request), prayer: saved.snapshot.prayer };
}

export const DAILY_BREAD_CONTEXT = "Jesus teaches his disciples to honor the Father, seek his will, ask for daily needs, and pray about forgiveness and protection.";
