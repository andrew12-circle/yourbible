import { forwardRef, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import {
  ChevronUp,
  Grid2X2,
  GripHorizontal,
  MoreHorizontal,
  Plus,
  Redo2,
  RotateCcw,
  Square,
  Undo2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { InkDrawTool, InkTool } from "@/lib/ink/types";
import {
  eraserRadiusFromSize,
  INK_ERASER_SIZES,
  nextInkEraserSize,
} from "@/lib/ink/eraser";
import { INK_TOOL_PRESETS } from "@/lib/ink/toolPresets";
import { INK_PEN_SIZES } from "@/lib/ink/strokeRender";
import { cn } from "@/lib/utils";
import { InkToolSilhouette, InkToolSilhouetteSlot } from "./InkToolSilhouette";
import { ScrollableInkToolStrip } from "./ScrollableInkToolStrip";

export type SketchPaper = "blank" | "ruled" | "legal" | "graph" | "dot";

type PenColor = { name: string; value: string };

/** Tool strip order — matches Apple Pencil / Handwritten reference. */
export const SKETCH_TOOL_ITEMS: { id: InkTool; label: string }[] = [
  { id: "fineline", label: "Fine tip" },
  { id: "fountain", label: "Pen" },
  { id: "marker", label: "Marker" },
  { id: "pencil", label: "Pencil" },
  { id: "highlighter", label: "Highlighter" },
  { id: "eraser", label: "Eraser" },
  { id: "ruler", label: "Ruler" },
  { id: "lasso", label: "Lasso" },
];

const READER_TOOL_ITEMS = SKETCH_TOOL_ITEMS.filter(
  (t) => t.id !== "ruler" && t.id !== "eraser",
);

const READER_ERASER_ITEM = SKETCH_TOOL_ITEMS.find((t) => t.id === "eraser")!;

const APPLE_PALETTE = [
  { name: "White", value: "#ffffff" },
  { name: "Blue", value: "#007aff" },
  { name: "Green", value: "#34c759" },
  { name: "Yellow", value: "#ffcc00" },
  { name: "Red", value: "#ff3b30" },
] as const;

function normalizeHex(c: string) {
  return c.trim().toLowerCase();
}

function colorMatchesPalette(current: string, swatch: string) {
  return normalizeHex(current) === normalizeHex(swatch);
}

type Props = {
  /** `reader` — Bible page ink (no ruler/lasso/paper). */
  variant?: "sketch" | "reader";
  isNightMode: boolean;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  tool: InkTool;
  /** Last writing tool, restored by the compact pen button after erasing. */
  quickPenTool?: InkDrawTool;
  /** Notebook navigation trigger, shared by compact and expanded controls. */
  notepadActions?: ReactNode;
  color: string;
  size: number;
  penColors: PenColor[];
  paper: SketchPaper;
  hasStrokes: boolean;
  redoCount: number;
  drawWithFinger: boolean;
  rulerVisible: boolean;
  snapToRuler: boolean;
  tabletPortrait?: boolean;
  /** Reader-only compact ink dock. Notepad tools always wrap instead of scrolling. */
  compactInkLayout?: boolean;
  /** Collapsed pen chip alignment (artifact journal: top-left; Bible reader: top-right). */
  collapsedAnchor?: "center" | "start" | "end";
  /** Pin toolbar over the paper (no reserved vertical space). */
  floatOverPaper?: boolean;
  placement?: "top" | "bottom";
  onToolChange: (tool: InkTool) => void;
  onColorChange: (color: string) => void;
  onSizeChange: (size: number) => void;
  onPaperChange: (paper: SketchPaper) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  onDrawWithFingerChange: (v: boolean) => void;
  onSnapToRulerChange: (v: boolean) => void;
  customColorInputRef?: React.RefObject<HTMLInputElement | null>;
  /** Bible reader: remove ink on every page in this chapter. */
  onClearChapterInk?: () => void;
};

const COLOR_SWATCH_SHADOW =
  "shadow-[inset_0_1px_2px_rgba(255,255,255,0.7),inset_0_-2px_4px_rgba(0,0,0,0.12),0_4px_10px_rgba(0,0,0,0.08)]";

function ToolbarDivider({ isNightMode }: { isNightMode: boolean }) {
  return (
    <div
      className={cn(
        "mx-1 h-11 w-px shrink-0 self-center",
        isNightMode
          ? "bg-gradient-to-b from-transparent via-white/20 to-transparent"
          : "bg-gradient-to-b from-transparent via-black/12 to-transparent",
      )}
      aria-hidden
    />
  );
}

/** Inset tray groups a toolbar zone (tools, colors, actions). */
function ToolbarTray({
  isNightMode,
  className,
  children,
  flat = false,
  "aria-label": ariaLabel,
}: {
  isNightMode: boolean;
  flat?: boolean;
  className?: string;
  children: React.ReactNode;
  "aria-label"?: string;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center rounded-2xl p-0.5",
        !flat && (isNightMode
          ? "bg-black/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),inset_0_-1px_0_rgba(0,0,0,0.35)]"
          : "bg-black/[0.045] shadow-[inset_0_1px_2px_rgba(0,0,0,0.07),inset_0_-1px_0_rgba(255,255,255,0.65)]"),
        className,
      )}
      aria-label={ariaLabel}
    >
      {children}
    </div>
  );
}

const SKETCH_MENU_CONTENT_CLASS = "z-[100]";

type PillCircleButtonProps = ComponentPropsWithoutRef<"button"> & {
  isNightMode: boolean;
  label: string;
  children: ReactNode;
  flat?: boolean;
};

const PillCircleButton = forwardRef<HTMLButtonElement, PillCircleButtonProps>(
  function PillCircleButton(
    { isNightMode, label, children, className, flat = false, type = "button", ...props },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        aria-label={label}
        title={label}
        className={cn(
          "grid h-10 w-10 shrink-0 place-items-center rounded-full border-none transition",
          flat
            ? cn(
                "relative isolate h-10 w-9 bg-transparent before:absolute before:inset-[5px] before:-z-10 before:rounded-full before:transition-colors before:content-[''] [&_svg]:h-[15px] [&_svg]:w-[15px] disabled:opacity-35",
                isNightMode ? "text-white/85 before:bg-white/10 hover:before:bg-white/20" : "text-neutral-600 before:bg-black/[0.065] hover:before:bg-black/[0.12]",
              )
            : isNightMode
              ? "bg-white/[0.12] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_6px_16px_rgba(0,0,0,0.28)] hover:bg-white/[0.18] disabled:opacity-30"
              : "bg-[rgba(245,245,247,0.85)] text-neutral-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_16px_rgba(0,0,0,0.08)] hover:bg-[rgba(245,245,247,0.95)] disabled:opacity-30",
          className,
        )}
        {...props}
      >
        {children}
      </button>
    );
  },
);

export default function SketchInkToolbar({
  variant = "sketch",
  isNightMode,
  collapsed,
  onCollapsedChange,
  tool,
  quickPenTool = "fineline",
  notepadActions,
  color,
  size,
  penColors,
  paper,
  hasStrokes,
  redoCount,
  drawWithFinger,
  rulerVisible,
  snapToRuler,
  compactInkLayout = false,
  collapsedAnchor = "center",
  floatOverPaper = false,
  placement = "top",
  onToolChange,
  onColorChange,
  onSizeChange,
  onPaperChange,
  onUndo,
  onRedo,
  onClear,
  onDrawWithFingerChange,
  onSnapToRulerChange,
  customColorInputRef,
  onClearChapterInk,
}: Props) {
  const [moreOpen, setMoreOpen] = useState(false);
  const isReader = variant === "reader";
  const toolItems = isReader ? READER_TOOL_ITEMS : SKETCH_TOOL_ITEMS;
  const isDrawTool = tool !== "ruler" && tool !== "lasso";
  const isEraser = tool === "eraser";
  const isPenActive = isDrawTool && !isEraser;
  const restoredPenTool = quickPenTool === "eraser" ? "fineline" : quickPenTool;
  const palette: readonly PenColor[] = isNightMode
    ? APPLE_PALETTE
    : [{ name: "Black", value: "#000000" }, ...APPLE_PALETTE.slice(1)];
  const canPickColor = !isEraser;
  const canAdjustSize = isDrawTool || isEraser;
  const customColorActive =
    isDrawTool && !palette.some((c) => colorMatchesPalette(color, c.value));
  const atBottom = placement === "bottom";

  const selectTool = (next: InkTool) => {
    onToolChange(next);
    // The notepad owns per-tool settings so a quick eraser round trip can
    // restore the exact pen width and color instead of resetting to presets.
    if (!isReader) return;
    if (next === "eraser") {
      onSizeChange(INK_TOOL_PRESETS.eraser.defaultSize);
    } else if (next !== "ruler" && next !== "lasso") {
      const preset = INK_TOOL_PRESETS[next as InkDrawTool];
      onSizeChange(preset.defaultSize);
      if (preset.defaultColor) onColorChange(preset.defaultColor);
    }
  };

  const pillChrome = cn(
    "sticky top-1 z-50 mx-auto flex min-w-0 shrink items-center gap-0 px-2",
    "border backdrop-blur-[36px] backdrop-saturate-[180%]",
    isReader
      ? cn(
          "h-[72px] w-full rounded-full",
          "max-w-[min(calc(100vw-env(safe-area-inset-left,0px)-env(safe-area-inset-right,0px)-0.75rem),640px)]",
        )
      : "min-h-[76px] w-max max-w-[min(100%,900px)] rounded-[38px] px-3 py-0",
    isReader
      ? isNightMode
        ? "border-white/[0.14] bg-[rgba(18,18,22,0.82)] shadow-[0_22px_56px_rgba(0,0,0,0.45),0_4px_12px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.16),inset_0_-1px_0_rgba(0,0,0,0.4)]"
        : "border-[rgba(255,255,255,0.9)] bg-[rgba(255,255,255,0.82)] shadow-[0_20px_48px_rgba(0,0,0,0.16),0_4px_10px_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.98),inset_0_-1px_0_rgba(0,0,0,0.04)]"
      : isNightMode
        ? "border-white/10 bg-[rgba(39,39,42,0.92)] shadow-[0_10px_42px_rgba(0,0,0,0.34)]"
        : "border-white/60 bg-[rgba(244,244,245,0.94)] shadow-[0_9px_38px_rgba(0,0,0,0.14)]",
  );

  const ringOffset = isNightMode ? "ring-offset-[rgba(18,18,22,0.76)]" : "ring-offset-[rgba(255,255,255,0.78)]";

  if (collapsed) {
    if (!isReader) {
      const quickButtonClass = cn(
        "pointer-events-auto relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full border shadow-md transition active:scale-95",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3676B4] focus-visible:ring-offset-2",
        isNightMode
          ? "border-white/20 bg-[rgba(18,18,22,0.82)] backdrop-blur-[32px] hover:bg-[rgba(28,28,32,0.9)]"
          : "border-white/90 bg-white/85 backdrop-blur-[32px] hover:bg-white/95",
      );
      return (
        <div
          role="toolbar"
          aria-label="Notepad quick tools"
          className={cn(
            "pointer-events-none z-50 flex items-center gap-2.5",
            floatOverPaper
              ? cn(
                  "absolute bottom-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]",
                  collapsedAnchor === "start"
                    ? "left-[max(0.75rem,env(safe-area-inset-left,0px))]"
                    : collapsedAnchor === "end"
                      ? "right-[max(0.75rem,env(safe-area-inset-right,0px))]"
                      : "left-1/2 -translate-x-1/2",
                )
              : cn(
                  "sticky bottom-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] px-3",
                  collapsedAnchor === "start" ? "justify-start" : collapsedAnchor === "end" ? "justify-end" : "justify-center",
                ),
          )}
          style={{ touchAction: "manipulation" }}
        >
          <button
            type="button"
            aria-label={isPenActive ? "Show markup tools" : "Use pen"}
            title={isPenActive ? "Show markup tools" : "Use pen"}
            aria-pressed={isPenActive}
            aria-expanded={false}
            className={cn(quickButtonClass, isPenActive && "ring-2 ring-[#3676B4]/70")}
            onClick={() => {
              if (isPenActive) onCollapsedChange(false);
              else selectTool(restoredPenTool);
            }}
          >
            <InkToolSilhouette
              tool={isPenActive ? tool : restoredPenTool}
              active={isPenActive}
              accentColor={color}
              variant="chip"
            />
          </button>
          <button
            type="button"
            aria-label="Eraser"
            title="Eraser"
            aria-pressed={isEraser}
            className={cn(quickButtonClass, isEraser && "ring-2 ring-[#3676B4]/70")}
            onClick={() => selectTool("eraser")}
          >
            <InkToolSilhouette tool="eraser" active={isEraser} variant="chip" />
          </button>
          {notepadActions}
        </div>
      );
    }
    return (
      <div
        className={cn(
          "pointer-events-none z-50 flex",
          floatOverPaper
            ? cn(
                "absolute",
                atBottom ? "bottom-2" : "top-2",
                collapsedAnchor === "start"
                  ? "left-[max(0.5rem,env(safe-area-inset-left,0px))]"
                  : collapsedAnchor === "end"
                    ? "right-[max(0.5rem,env(safe-area-inset-right,0px))]"
                    : "left-1/2 -translate-x-1/2",
              )
            : cn(
                "sticky px-3",
                atBottom ? "bottom-1" : "top-1",
                collapsedAnchor === "start"
                  ? "justify-start pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-3"
                  : collapsedAnchor === "end"
                    ? "justify-end pr-[max(0.75rem,env(safe-area-inset-right,0px))] pl-3"
                    : "justify-center",
              ),
        )}
      >
        <button
          type="button"
          onClick={() => onCollapsedChange(false)}
          aria-label={isReader ? "Show ink tools" : "Show markup tools"}
          aria-expanded={false}
          className={cn(
            "pointer-events-auto relative flex items-center justify-center overflow-hidden rounded-full shadow-md transition active:scale-95",
            floatOverPaper ? "h-12 w-12 border-2" : "h-14 w-14 border-[3px] shadow-lg",
            floatOverPaper
              ? isNightMode
                ? "border-white/20 bg-white/10 backdrop-blur-[32px] hover:bg-white/15"
                : "border-border/55 bg-muted/35 backdrop-blur-[32px] hover:bg-muted/45"
              : isNightMode
                ? "border-white/25 bg-[rgba(18,18,22,0.78)] backdrop-blur-[32px] hover:bg-[rgba(28,28,32,0.88)]"
                : "border-black/[0.08] bg-[rgba(255,255,255,0.72)] backdrop-blur-[32px] hover:bg-[rgba(255,255,255,0.82)]",
          )}
          style={{ borderColor: isDrawTool && !floatOverPaper ? color : undefined }}
        >
          {!floatOverPaper ? (
            <span
              className="absolute inset-1 rounded-full opacity-20"
              style={{ background: isDrawTool ? color : "#94a3b8" }}
              aria-hidden
            />
          ) : null}
          <InkToolSilhouette
            tool={tool}
            active
            accentColor={isDrawTool ? color : undefined}
            variant="chip"
          />
        </button>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "pointer-events-none z-50 flex justify-center",
        floatOverPaper
          ? cn("absolute inset-x-0 px-[max(0.75rem,env(safe-area-inset-left,0px),env(safe-area-inset-right,0px))]", atBottom ? isReader ? "bottom-2" : "bottom-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]" : "top-2")
          : cn("sticky px-3", atBottom ? isReader ? "bottom-1" : "bottom-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]" : "top-1"),
      )}
    >
      <div
        role="toolbar"
        aria-label={isReader ? "Bible page ink tools" : "Handwritten markup tools"}
        className={cn(pillChrome, "pointer-events-auto", isReader && "overflow-hidden")}
        data-reader-ink-toolbar={isReader ? "" : undefined}
        data-notepad-ink-dock={!isReader ? "" : undefined}
        style={{ touchAction: "manipulation" }}
      >
        {!isReader && (
          <button
            type="button"
            aria-label="Minimize tools"
            title="Minimize tools"
            onClick={() => onCollapsedChange(true)}
            className="absolute left-1/2 top-0 z-10 flex h-4 w-12 -translate-x-1/2 items-start justify-center rounded-full pt-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007aff]"
          >
            <span aria-hidden="true" className={cn("h-[3px] w-6 rounded-full", isNightMode ? "bg-white/20" : "bg-black/10")} />
          </button>
        )}
        <div className={cn(
          "flex min-w-0 w-full max-w-full items-center",
          isReader
            ? "gap-0 overflow-x-auto overscroll-x-contain scrollbar-hide"
            : "flex-wrap justify-center gap-x-1.5 gap-y-0",
        )}>
        {!isReader && notepadActions ? <div className="shrink-0">{notepadActions}</div> : null}
        <ToolbarTray isNightMode={isNightMode} flat={!isReader} aria-label="Undo, redo, and eraser" className="shrink-0 gap-0.5 px-0">
          <PillCircleButton isNightMode={isNightMode} flat={!isReader} label="Undo" disabled={!hasStrokes} onClick={onUndo}>
            <Undo2 className="h-4 w-4" strokeWidth={2} />
          </PillCircleButton>
          <PillCircleButton
            isNightMode={isNightMode}
            flat={!isReader}
            label="Redo"
            disabled={redoCount === 0}
            onClick={onRedo}
          >
            <Redo2 className="h-4 w-4" strokeWidth={2} />
          </PillCircleButton>
          {isReader ? (
            <InkToolSilhouetteSlot
              tool={READER_ERASER_ITEM.id}
              active={tool === "eraser"}
              isNightMode={isNightMode}
              label={READER_ERASER_ITEM.label}
              onClick={() => selectTool("eraser")}
            />
          ) : null}
        </ToolbarTray>

        {isReader ? <ToolbarDivider isNightMode={isNightMode} /> : null}

        {isReader ? (
          <ScrollableInkToolStrip
            isNightMode={isNightMode}
            aria-label="Drawing tools"
            className={cn(
              "min-w-0 flex-1",
              !compactInkLayout && "mr-1 max-w-[min(42vw,240px)]",
            )}
            trayClassName={isNightMode ? "bg-white/[0.08]" : "bg-[rgba(255,255,255,0.32)]"}
          >
            {toolItems.map(({ id, label }) => (
              <InkToolSilhouetteSlot
                key={id}
                tool={id}
                active={tool === id}
                isNightMode={isNightMode}
                accentColor={tool === id && id !== "lasso" ? color : undefined}
                label={label}
                onClick={() => selectTool(id)}
              />
            ))}
          </ScrollableInkToolStrip>
        ) : (
          <div
            role="group"
            aria-label="Drawing tools"
            data-notepad-tool-grid=""
            className="order-first flex w-full min-w-0 max-w-full shrink-0 flex-wrap items-end justify-center gap-x-0.5 sm:order-none sm:w-max"
          >
            {toolItems.map(({ id, label }) => {
              const active = tool === id || (id === "ruler" && rulerVisible);
              return (
                <InkToolSilhouetteSlot
                  key={id}
                  tool={id}
                  active={active}
                  isNightMode={isNightMode}
                  accentColor={
                    active && id !== "eraser" && id !== "ruler" && id !== "lasso" ? color : undefined
                  }
                  label={label}
                  notepad
                  onClick={() => selectTool(id)}
                />
              );
            })}
          </div>
        )}

        {isReader ? <ToolbarDivider isNightMode={isNightMode} /> : null}

        <ToolbarTray isNightMode={isNightMode} flat={!isReader} aria-label="Colors" className="shrink-0">
          <div className={cn("grid grid-cols-3 p-0.5", isReader ? "gap-1" : "gap-1.5")} role="group">
            {palette.map((c) => {
              const selected = colorMatchesPalette(color, c.value);
              return (
                <button
                  key={c.value}
                  type="button"
                  title={c.name}
                  aria-label={`Color ${c.name}`}
                  aria-pressed={selected}
                  disabled={!canPickColor}
                  onClick={() => onColorChange(c.value)}
                  className={cn(
                    "h-5 w-5 rounded-full border border-white/90 transition hover:scale-105 disabled:opacity-40",
                    isReader ? COLOR_SWATCH_SHADOW : "h-[22px] w-[22px] border-0 shadow-none",
                    selected && (isReader ? cn("ring-[1.5px] ring-white/95 ring-offset-1", ringOffset) : cn("ring-2 ring-offset-1", isNightMode ? "ring-white ring-offset-zinc-800" : "ring-zinc-800 ring-offset-zinc-100")),
                  )}
                  style={{ background: c.value }}
                />
              );
            })}
            <button
              type="button"
              title="Custom color"
              aria-label="Custom color"
              aria-pressed={customColorActive}
              disabled={!canPickColor}
              onClick={() => customColorInputRef?.current?.click()}
              className={cn(
                "h-5 w-5 rounded-full border border-white/90 disabled:opacity-40",
                isReader ? COLOR_SWATCH_SHADOW : "h-[22px] w-[22px] border-0 shadow-none",
                customColorActive && (isReader ? cn("ring-[1.5px] ring-white/95 ring-offset-1", ringOffset) : cn("ring-2 ring-offset-1", isNightMode ? "ring-white ring-offset-zinc-800" : "ring-zinc-800 ring-offset-zinc-100")),
              )}
              style={{
                background:
                  "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)",
              }}
            />
          </div>
        </ToolbarTray>

        {isReader ? <ToolbarDivider isNightMode={isNightMode} /> : null}

        <ToolbarTray isNightMode={isNightMode} flat={!isReader} aria-label="Markup actions" className="shrink-0 gap-0.5 px-0">
          <PillCircleButton
            isNightMode={isNightMode}
            flat={!isReader}
            label={isEraser ? `Eraser size ${size}` : `Stroke size ${size}`}
            disabled={!canAdjustSize}
            onClick={() => {
              if (isEraser) onSizeChange(nextInkEraserSize(size));
              else {
                const sizes = [...INK_PEN_SIZES];
                const idx = sizes.indexOf(size as (typeof sizes)[number]);
                onSizeChange(sizes[(idx + 1) % sizes.length] ?? 4);
              }
            }}
          >
            <span
              className="block rounded-full border border-neutral-400/50"
              style={{
                width: Math.min(
                  isEraser ? eraserRadiusFromSize(size) * 0.35 + 6 : size + 4,
                  18,
                ),
                height: Math.min(
                  isEraser ? eraserRadiusFromSize(size) * 0.35 + 6 : size + 4,
                  18,
                ),
                background: isEraser
                  ? isNightMode
                    ? "#94a3b8"
                    : "#64748b"
                  : isDrawTool
                    ? color
                    : isNightMode
                      ? "#94a3b8"
                      : "#64748b",
              }}
            />
          </PillCircleButton>

          <DropdownMenu open={moreOpen} onOpenChange={setMoreOpen} modal={false}>
            <DropdownMenuTrigger asChild>
              <PillCircleButton isNightMode={isNightMode} flat={!isReader} label="More tools">
                <MoreHorizontal className="h-5 w-5" strokeWidth={2} />
              </PillCircleButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side={atBottom ? "top" : "bottom"} sideOffset={10} className={cn("w-56", SKETCH_MENU_CONTENT_CLASS, !isReader && "w-64 rounded-2xl border-white/20 p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.18)] backdrop-blur-xl", !isReader && (isNightMode ? "bg-zinc-800/95 text-zinc-100" : "bg-zinc-100/95 text-zinc-900"))}>
              {!isReader ? (
                <>
                  <DropdownMenuLabel>Markup</DropdownMenuLabel>
                  <DropdownMenuCheckboxItem
                    checked={drawWithFinger}
                    onCheckedChange={(v) => onDrawWithFingerChange(v === true)}
                    onSelect={(event) => event.preventDefault()}
                    className="min-h-10 justify-between gap-2 rounded-lg px-2 [&>span:first-child]:hidden"
                  >
                    <span>Draw with finger</span>
                    <span aria-hidden="true" className={cn("relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors", drawWithFinger ? "bg-[#34c759]" : isNightMode ? "bg-white/20" : "bg-black/15")}>
                      <span className={cn("absolute left-0.5 top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform", drawWithFinger && "translate-x-4")} />
                    </span>
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem
                    checked={snapToRuler}
                    onCheckedChange={(v) => onSnapToRulerChange(v === true)}
                    onSelect={(event) => event.preventDefault()}
                    className="min-h-10 justify-between gap-2 rounded-lg px-2 [&>span:first-child]:hidden"
                  >
                    <span>Snap strokes to ruler</span>
                    <span aria-hidden="true" className={cn("relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors", snapToRuler ? "bg-[#34c759]" : isNightMode ? "bg-white/20" : "bg-black/15")}>
                      <span className={cn("absolute left-0.5 top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform", snapToRuler && "translate-x-4")} />
                    </span>
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Paper</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={paper} onValueChange={(v) => onPaperChange(v as SketchPaper)}>
                    <DropdownMenuRadioItem value="ruled">
                      <GripHorizontal className="mr-2 h-3.5 w-3.5" /> Notebook
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="legal">Yellow pad</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="blank">
                      <Square className="mr-2 h-3.5 w-3.5" /> Blank
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="graph">
                      <Grid2X2 className="mr-2 h-3.5 w-3.5" /> Graph
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="dot">Dot grid</DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              {isReader ? (
                <>
                  <DropdownMenuItem onClick={() => selectTool("lasso")}>Lasso</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => selectTool("eraser")}>Eraser</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Eraser size</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={String(size)}
                    onValueChange={(v) => {
                      selectTool("eraser");
                      onSizeChange(Number(v));
                    }}
                  >
                    {INK_ERASER_SIZES.map((s) => (
                      <DropdownMenuRadioItem key={s} value={String(s)}>
                        {s === 16 ? "Small" : s === 36 ? "Medium" : s === 72 ? "Large" : s === 96 ? "Extra large" : `${s}px`}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuItem onClick={onClear} disabled={!hasStrokes} className="text-destructive">
                <RotateCcw className="mr-2 h-3.5 w-3.5" /> Clear this page
              </DropdownMenuItem>
              {isReader && onClearChapterInk ? (
                <DropdownMenuItem
                  onClick={onClearChapterInk}
                  className="text-destructive focus:text-destructive"
                >
                  <RotateCcw className="mr-2 h-3.5 w-3.5" /> Clear chapter ink
                </DropdownMenuItem>
              ) : null}
              {!isReader && penColors.length > 6 ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>All colors</DropdownMenuLabel>
                  <div className="flex flex-wrap gap-1.5 p-2">
                    {penColors.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        title={c.name}
                        className="h-6 w-6 rounded-full border"
                        style={{ background: c.value }}
                        onClick={() => onColorChange(c.value)}
                      />
                    ))}
                  </div>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>

          {!isReader ? (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <PillCircleButton isNightMode={isNightMode} flat label="Paper type">
                  <Plus className="h-5 w-5" strokeWidth={2} />
                </PillCircleButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" side={atBottom ? "top" : "bottom"} sideOffset={10} className={cn(SKETCH_MENU_CONTENT_CLASS, "rounded-2xl p-1.5 shadow-xl", isNightMode ? "bg-zinc-800/95 text-zinc-100" : "bg-zinc-100/95 text-zinc-900")}>
                <DropdownMenuLabel>Paper</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={paper} onValueChange={(v) => onPaperChange(v as SketchPaper)}>
                  <DropdownMenuRadioItem value="ruled">Notebook</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="legal">Yellow pad</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="blank">Blank</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="graph">Graph</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="dot">Dot</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}

          {isReader && (
            <PillCircleButton
              isNightMode={isNightMode}
              label="Minimize tools"
              onClick={() => onCollapsedChange(true)}
            >
              <ChevronUp className="h-5 w-5" strokeWidth={2} />
            </PillCircleButton>
          )}
        </ToolbarTray>
        </div>
      </div>
    </div>
  );
}
