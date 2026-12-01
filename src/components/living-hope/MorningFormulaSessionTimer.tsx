import { Timer, Volume2, VolumeX, Pause, Play, Plus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  formatFormulaCountdown,
  SESSION_DURATION_OPTIONS,
  type SessionDurationMin,
} from "@/lib/livingHope/morningFormulaTimer";
import { lh } from "@/lib/livingHope/themeClasses";
import { cn } from "@/lib/utils";

type Props = {
  durationMin: SessionDurationMin;
  onDurationChange: (next: SessionDurationMin) => void;
  stepRemainingMs: number;
  sessionRemainingMs: number;
  stepExpired: boolean;
  visible: boolean;
  paused?: boolean;
  onPause?: () => void;
  onResume?: () => void;
  onAddTime?: () => void;
  soundCuesEnabled: boolean;
  onSoundCuesEnabledChange: (enabled: boolean) => void;
};

export function MorningFormulaDurationPicker({
  durationMin,
  onDurationChange,
}: Pick<Props, "durationMin" | "onDurationChange">) {
  return (
    <div className="space-y-2">
      <p className={cn(lh.label, "mb-0")}>How long do you have?</p>
      <div className="flex gap-1.5">
        {SESSION_DURATION_OPTIONS.map((option) => {
          const active = durationMin === option;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => onDurationChange(option)}
              className={cn(
                "flex-1 rounded-lg py-2.5 text-[13px] font-semibold tabular-nums transition-colors",
                active
                  ? "bg-foreground text-background"
                  : "bg-muted text-muted-foreground hover:bg-muted/80",
              )}
            >
              {option} min
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MorningFormulaSessionTimer({
  durationMin,
  onDurationChange,
  stepRemainingMs,
  sessionRemainingMs,
  stepExpired,
  visible,
  paused = false, onPause, onResume, onAddTime,
  soundCuesEnabled,
  onSoundCuesEnabledChange,
}: Props) {
  if (!visible) return null;

  return (
    <div className="flex items-center gap-1">
    {onPause && onResume && <button type="button" className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-muted" aria-label={paused ? "Resume session" : "Pause session"} onClick={paused ? onResume : onPause}>{paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}</button>}
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex min-h-11 items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-muted-foreground transition-colors",
            "hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50",

          )}
          aria-label={`Step pace: ${formatFormulaCountdown(stepRemainingMs)} remaining`}
        >
          <Timer className="h-4 w-4" aria-hidden />
          <span className="font-medium tabular-nums text-foreground">
            {paused ? formatFormulaCountdown(stepRemainingMs) + " · paused" : stepExpired ? "Ready" : formatFormulaCountdown(stepRemainingMs)}
          </span>
          <span className="hidden sm:inline">step</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-4">
        <p className="mb-3 text-sm tabular-nums">{stepExpired ? "Stay as long as you need." : `${formatFormulaCountdown(stepRemainingMs)} suggested for this step`} · {formatFormulaCountdown(sessionRemainingMs)} in your session</p>
        <div className="flex items-center gap-2 mb-3">
          <Timer className="h-4 w-4 text-amber-600" aria-hidden />
          <p className="text-[13px] font-semibold">Session pace</p>
        </div>
        <p className={cn(lh.footnote, "mb-3")}>
          This is a suggested pace, not a deadline. Continue when ready, change your session length here.
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={soundCuesEnabled}
          onClick={() => onSoundCuesEnabledChange(!soundCuesEnabled)}
          className="mb-3 flex min-h-11 w-full items-center justify-between rounded-lg bg-muted px-3 py-2 text-left transition-colors hover:bg-muted/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
        >
          <span className="flex items-center gap-2">
            {soundCuesEnabled ? <Volume2 className="h-4 w-4 text-amber-600" aria-hidden /> : <VolumeX className="h-4 w-4 text-muted-foreground" aria-hidden />}
            <span>
              <span className="block text-[13px] font-semibold">Sound cues</span>
              <span className="block text-[11px] text-muted-foreground">1 min · 30 sec · final 5 · finish</span>
            </span>
          </span>
          <span className="text-[12px] font-semibold">{soundCuesEnabled ? "On" : "Off"}</span>
        </button>
        {onAddTime && <button type="button" className="mb-3 flex min-h-11 w-full items-center gap-2 rounded-lg bg-muted px-3 text-sm font-medium" onClick={onAddTime}><Plus className="h-4 w-4" />Add 5 minutes</button>}
        <div className="flex gap-1.5">
          {SESSION_DURATION_OPTIONS.map((option) => {
            const active = durationMin === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
              onClick={() => onDurationChange(option)}
                className={cn(
                  "flex-1 rounded-lg py-2 text-[12px] font-semibold tabular-nums transition-colors",
                  active
                    ? "bg-foreground text-background"
                    : "bg-muted text-muted-foreground hover:bg-muted/80",
                )}
              >
                {option}m
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
    </div>
  );
}
