import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getLatestDailyBread } from "@/lib/livingHope/api";
import { type DailyBreadDraft, resumeDailyBread, startDailyBread } from "@/lib/livingHope/dailyBread";
import { localDateISO } from "@/lib/lifePriorities";
import { listPrayerRequests } from "@/lib/prayer/api";

export function useDailyBread(userId: string | undefined, enabled: boolean) {
  const [draft, setDraft] = useState<DailyBreadDraft>({});
  const today = localDateISO();
  const requests = useQuery({
    queryKey: ["daily-bread", "requests", userId],
    queryFn: () => listPrayerRequests(userId!),
    enabled: Boolean(userId) && enabled,
  });
  const latest = useQuery({
    queryKey: ["daily-bread", "latest", userId, today],
    queryFn: () => getLatestDailyBread(userId!),
    enabled: Boolean(userId) && enabled && draft.selection === undefined,
  });

  const saved = latest.data;
  const savedRequest = requests.data?.find((request) => request.id === saved?.snapshot.requestId);
  const resumed = saved && savedRequest ? resumeDailyBread(saved, savedRequest, today) : undefined;
  const selection = draft.selection === undefined ? resumed : draft.selection;
  const request = requests.data?.find(({ id }) => id === selection?.requestId);
  const previousAction = saved && saved.reviewDate < today && saved.snapshot.requestId === selection?.requestId
    ? saved.snapshot.action
    : undefined;

  const select = (id: string) => {
    if (!id) {
      setDraft({ selection: null });
      return;
    }
    const nextRequest = requests.data?.find((row) => row.id === id);
    if (nextRequest) setDraft({ selection: startDailyBread(nextRequest) });
  };

  const edit = (patch: { prayer?: string; action?: string }) => {
    if (selection) setDraft((current) => ({ ...current, selection: { ...selection, ...patch } }));
  };

  const editUpdate = (text: string) => {
    if (!selection) return;
    setDraft({
      selection,
      update: { id: crypto.randomUUID(), requestId: selection.requestId, text },
    });
  };

  const clearUpdate = (id: string) => {
    setDraft((current) => current.update?.id === id ? { selection: current.selection } : current);
  };

  return { draft, setDraft, selection, request, requests, latest, previousAction, select, edit, editUpdate, clearUpdate };
}
