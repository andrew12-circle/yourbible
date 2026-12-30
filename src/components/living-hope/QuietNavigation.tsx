import { Ellipsis } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ritualStepLabel } from "@/lib/livingHope/morningRitual";
import { quietSteps } from "@/lib/livingHope/quietMorning";
import { cn } from "@/lib/utils";

export function QuietOptions({ onClassic, disabled, index, onGo }: {
  onClassic: () => void; disabled: boolean; index: number; onGo: (i: number) => void;
}) {
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Button type="button" disabled={disabled} variant="ghost" size="icon" className="h-11 w-11 rounded-full" aria-label="Session options"><Ellipsis /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="min-w-52">
      {quietSteps.slice(0, -1).map((step, i) => <DropdownMenuItem key={step.kind} className="min-h-11" onSelect={() => onGo(i)} disabled={index === i}>
        {i + 1}. {ritualStepLabel(step)}
      </DropdownMenuItem>)}
      <DropdownMenuSeparator />
      <DropdownMenuItem className="min-h-11" onSelect={onClassic}>Open full routine</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}

export function QuietProgress({ index }: { index: number }) {
  return <h1 data-morning-heading tabIndex={-1} className="flex shrink-0 justify-center gap-1 pb-2 outline-none">
    <span className="sr-only">{ritualStepLabel(quietSteps[index])}, step {index + 1} of 6</span>
    {quietSteps.slice(0, -1).map((step, i) => <span key={step.kind} aria-hidden="true" className={cn("h-[3px] w-3 rounded-full", i <= index ? "bg-primary" : "bg-border")} />)}
  </h1>;
}
