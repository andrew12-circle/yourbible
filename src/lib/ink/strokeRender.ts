import { drawFountainStroke, fountainPressureCurve } from "@/lib/ink/fountainStroke";
import { drawRefinedInk, isRefinableTool } from "@/lib/ink/premiumHandwriting";
import { isHandwritingCorner, smoothHandwritingPoints } from "@/lib/ink/handwritingSmoothing";
import { INK_TOOL_PRESETS, normalizeInkDrawTool } from "@/lib/ink/toolPresets";
import type { InkPoint, InkStroke } from "@/lib/ink/types";

export const INK_PEN_SIZES = [2, 4, 6, 10, 16, 20] as const;

export const INK_PEN_COLORS = [
  { name: "Ink", value: "#111827" },
  { name: "Leather", value: "#5c4033" },
  { name: "Red", value: "#dc2626" },
  { name: "Amber", value: "#d97706" },
  { name: "Emerald", value: "#059669" },
  { name: "Sky", value: "#0284c7" },
] as const;

export function strokeWidth(stroke: InkStroke, pressure: number): number {
  const preset = INK_TOOL_PRESETS[normalizeInkDrawTool(stroke.tool)];
  if (stroke.tool === "eraser") return stroke.size * preset.widthMultiplier;
  const { min, max } = preset.pressureRange;
  const factor = min + (max - min) * Math.max(0, Math.min(1, pressure));
  return stroke.size * preset.widthMultiplier * factor;
}

export function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: InkStroke,
  opts?: {
    penOpacity?: number;
    colorForStroke?: (hex: string) => string;
    /** Journal-only cleanup; stored points and reader ink remain unchanged. */
    smoothHandwriting?: boolean;
  },
) {
  const tool = normalizeInkDrawTool(stroke.tool);
  // Opt-in per stroke, preserving the appearance of all existing notebooks and reader ink.
  if (opts?.smoothHandwriting && stroke.refinement !== undefined && isRefinableTool(tool)) {
    const preset = INK_TOOL_PRESETS[tool];
    const color = opts.colorForStroke?.(stroke.color) ?? hexWithAlpha(stroke.color, (opts.penOpacity ?? 1) * preset.opacity);
    drawRefinedInk(ctx, stroke, stroke.refinement, (point) => {
      const pressure = Math.max(0, Math.min(1, point.p));
      const width = tool === "fountain"
        ? stroke.size * (preset.pressureRange.min + (preset.pressureRange.max - preset.pressureRange.min) * fountainPressureCurve(pressure))
        : strokeWidth(stroke, pressure);
      // Only the pencil shades wider at an oblique angle; fineliners stay crisp.
      return tool === "pencil" && point.tilt !== undefined ? width * (1 + Math.min(80, point.tilt) / 160) : width;
    }, color);
    return;
  }
  const smoothHandwriting = opts?.smoothHandwriting && tool !== "eraser" && tool !== "highlighter";
  const normalized: InkStroke = {
    ...stroke,
    tool,
    points: smoothHandwriting ? smoothHandwritingPoints(stroke.points) : stroke.points,
  };
  const preset = INK_TOOL_PRESETS[tool];
  const pts = normalized.points;
  if (pts.length === 0) return;

  const baseOpacity = (opts?.penOpacity ?? 1) * preset.opacity;
  const strokeColor =
    opts?.colorForStroke?.(normalized.color) ?? hexWithAlpha(normalized.color, baseOpacity);

  if (tool === "fountain") {
    drawFountainStroke(ctx, normalized, strokeColor, baseOpacity);
    return;
  }

  ctx.lineCap = tool === "highlighter" ? "square" : "round";
  ctx.lineJoin = "round";

  if (tool === "eraser") {
    ctx.globalCompositeOperation = "destination-out";
    ctx.strokeStyle = "rgba(0,0,0,1)";
  } else if (tool === "highlighter") {
    ctx.globalCompositeOperation = "multiply";
    ctx.strokeStyle = strokeColor;
  } else if (tool === "pencil") {
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = strokeColor;
  } else {
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = strokeColor;
  }

  if (pts.length === 1) {
    const p = pts[0];
    const w = strokeWidth(normalized, p.p);
    ctx.beginPath();
    ctx.arc(p.x, p.y, w / 2, 0, Math.PI * 2);
    ctx.fillStyle = tool === "eraser" ? "rgba(0,0,0,1)" : strokeColor;
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    return;
  }

  if (smoothHandwriting) {
    drawContinuousHandwritingStroke(ctx, normalized);
    ctx.globalCompositeOperation = "source-over";
    return;
  }

  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;
    const w = strokeWidth(normalized, (a.p + b.p) / 2);
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(a.x, a.y, midX, midY);
    ctx.stroke();
  }

  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  const wLast = strokeWidth(normalized, last.p);
  ctx.lineWidth = wLast;
  ctx.beginPath();
  ctx.moveTo((prev.x + last.x) / 2, (prev.y + last.y) / 2);
  ctx.lineTo(last.x, last.y);
  ctx.stroke();

  ctx.globalCompositeOperation = "source-over";
}

/**
 * Each segment begins where the previous one ended. The older sketch renderer
 * restarted at each raw sample, leaving half-sample gaps in quick pen strokes.
 * Midpoint curves soften joins without changing the first/last tip position.
 */
function drawContinuousHandwritingStroke(ctx: CanvasRenderingContext2D, stroke: InkStroke) {
  const points = stroke.points;
  const first = points[0];
  let startX = first.x;
  let startY = first.y;

  for (let index = 0; index < points.length - 1; index++) {
    const point = points[index];
    const next = points[index + 1];
    const endX = (point.x + next.x) / 2;
    const endY = (point.y + next.y) / 2;
    ctx.lineWidth = strokeWidth(stroke, point.p);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    if (index > 0 && isHandwritingCorner(points[index - 1], point, next)) {
      ctx.lineTo(point.x, point.y);
      ctx.lineTo(endX, endY);
    } else {
      ctx.quadraticCurveTo(point.x, point.y, endX, endY);
    }
    ctx.stroke();
    startX = endX;
    startY = endY;
  }

  const last = points[points.length - 1];
  ctx.lineWidth = strokeWidth(stroke, last.p);
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function hexWithAlpha(hex: string, alpha: number): string {
  const normalized = hex.replace("#", "");
  if (normalized.length !== 6) return hex;
  const r = Number.parseInt(normalized.slice(0, 2), 16);
  const g = Number.parseInt(normalized.slice(2, 4), 16);
  const b = Number.parseInt(normalized.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function normalizeInkPressure(pressure: number, pointerType: string): number {
  if (pointerType === "pen" && pressure > 0 && pressure <= 1) return pressure;
  if (pressure > 0 && pressure <= 1) return pressure;
  return 0.5;
}

export function getInkPointFromCanvasEvent(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
  pressure: number,
  pointerType: string,
): InkPoint {
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  return { x, y, p: normalizeInkPressure(pressure, pointerType) };
}

export { projectPointOntoRuler, RULER_BAND_HEIGHT } from "@/lib/journal/sketchRuler";
