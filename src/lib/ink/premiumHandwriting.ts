import { isHandwritingCorner } from "./handwritingSmoothing";
import { applyHandwritingAlignment } from "./handwritingAlignment";
import type { HandwritingRefinement, InkPoint, InkStroke } from "./types";

export const HANDWRITING_LEVELS = ["off", "subtle", "natural", "enhanced"] as const;
const STORAGE_KEY = "yourbible:handwriting-refinement";
const SETTINGS = {
  off: { strength: 0, limit: 0 },
  subtle: { strength: 0.20, limit: 0.8 },
  natural: { strength: 0.36, limit: 1.5 },
  enhanced: { strength: 0.52, limit: 2.4 },
} as const;

export function isHandwritingRefinement(value: unknown): value is HandwritingRefinement {
  return typeof value === "string" && HANDWRITING_LEVELS.some((level) => level === value);
}

export function loadHandwritingRefinement(): HandwritingRefinement {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isHandwritingRefinement(value) ? value : "natural";
  } catch { return "natural"; }
}

export function saveHandwritingRefinement(value: HandwritingRefinement) {
  try { localStorage.setItem(STORAGE_KEY, value); } catch { /* storage unavailable */ }
}

export function isRefinableTool(tool: InkStroke["tool"]) {
  return tool === "fineline" || tool === "fountain" || tool === "pencil" || tool === "marker";
}

/** Rendering-only, bounded perpendicular jitter correction. Do not move
 * endpoints, deliberate turns, or change spacing along the stroke. */
export function refineInkPoints(points: readonly InkPoint[], mode: HandwritingRefinement): InkPoint[] {
  const { strength, limit } = SETTINGS[mode];
  return points.map((p, i) => {
    if (i === 0 || i === points.length - 1 || mode === "off") return { ...p };
    const a = points[i - 1], b = points[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 0.001 || isHandwritingCorner(a, p, b)) return { ...p };
    const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (length * length);
    if (t <= 0 || t >= 1) return { ...p };
    const nx = -dy / length, ny = dx / length;
    const error = (p.x - a.x) * nx + (p.y - a.y) * ny;
    const shift = Math.max(-limit, Math.min(limit, -error * strength));
    return {
      ...p, x: p.x + nx * shift, y: p.y + ny * shift,
      p: Math.max(0, Math.min(1, p.p + ((a.p + b.p) / 2 - p.p) * strength * 0.6)),
    };
  });
}

const interpolate = (a: number, b: number, t: number) => a + (b - a) * t;

/** Short cubic segments with strictly bounded control points. Dense Pencil
 * samples remain dense; sparse samples are interpolated for continuous width. */
export function sampleInkCurve(points: readonly InkPoint[], mode: HandwritingRefinement): InkPoint[] {
  if (points.length < 2 || mode === "off") return points.map((p) => ({ ...p }));
  const output = [{ ...points[0] }];
  const limit = SETTINGS[mode].limit;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 2)];
    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.min(12, Math.ceil(distance / 2.5)));
    const cornerA = i > 0 && isHandwritingCorner(prev, a, b);
    const cornerB = i + 2 < points.length && isHandwritingCorner(a, b, next);
    // Tangents may deviate from the chord by at most the refinement budget.
    const control = (x: number, y: number, linearX: number, linearY: number) => {
      const dx = x - linearX, dy = y - linearY;
      const scale = Math.min(1, limit / Math.max(0.001, Math.hypot(dx, dy)));
      return { x: linearX + dx * scale, y: linearY + dy * scale };
    };
    const ax = interpolate(a.x, b.x, 1 / 3), ay = interpolate(a.y, b.y, 1 / 3);
    const bx = interpolate(a.x, b.x, 2 / 3), by = interpolate(a.y, b.y, 2 / 3);
    const c1 = cornerA ? { x: ax, y: ay } : control(a.x + (b.x - prev.x) / 6, a.y + (b.y - prev.y) / 6, ax, ay);
    const c2 = cornerB ? { x: bx, y: by } : control(b.x - (next.x - a.x) / 6, b.y - (next.y - a.y) / 6, bx, by);
    for (let j = 1; j <= steps; j++) {
      if (j === steps) { output.push({ ...b }); continue; }
      const t = j / steps, u = 1 - t;
      output.push({
        x: u*u*u*a.x + 3*u*u*t*c1.x + 3*u*t*t*c2.x + t*t*t*b.x,
        y: u*u*u*a.y + 3*u*u*t*c1.y + 3*u*t*t*c2.y + t*t*t*b.y,
        p: interpolate(a.p, b.p, t),
        ...(a.tilt !== undefined && b.tilt !== undefined ? { tilt: interpolate(a.tilt, b.tilt, t) } : {}),
      });
    }
  }
  return output;
}

/** One filled path of consistently wound variable-width strips and round joins.
 * Unlike per-segment strokes, this avoids seams and repeated alpha blending. */
export function drawRefinedInk(
  ctx: CanvasRenderingContext2D, stroke: InkStroke, mode: HandwritingRefinement,
  widthAt: (point: InkPoint, index: number, points: readonly InkPoint[]) => number,
  color: string,
) {
  const points = sampleInkCurve(refineInkPoints(applyHandwritingAlignment(stroke), mode), mode);
  if (!points.length) return;
  const widths = points.map((p, i) => Math.max(0.05, widthAt(p, i, points)));
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const a = points[i], radius = widths[i] / 2;
    // Explicit moveTo separates every subpath. All subpaths wind clockwise.
    ctx.moveTo(a.x + radius, a.y);
    ctx.arc(a.x, a.y, radius, 0, Math.PI * 2);
    const b = points[i + 1];
    if (!b) continue;
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    if (length < 0.001) continue;
    const nx = -dy / length, ny = dx / length, r1 = widths[i + 1] / 2;
    const x = a.x - nx * radius, y = a.y - ny * radius;
    ctx.moveTo(x, y);
    ctx.lineTo(b.x - nx * r1, b.y - ny * r1);
    ctx.lineTo(b.x + nx * r1, b.y + ny * r1);
    ctx.lineTo(a.x + nx * radius, a.y + ny * radius);
    ctx.lineTo(x, y);
  }
  ctx.fill();
  ctx.restore();
}

/** Browser-predicted points are temporary, bounded, and never touch stored ink. */
export function previewPredictedInk(
  stroke: InkStroke, events: readonly PointerEvent[], now: number,
  convert: (event: PointerEvent) => InkPoint, maxDistance: number,
): InkPoint[] {
  const last = stroke.points.at(-1);
  if (!last || !isRefinableTool(stroke.tool)) return [];
  const result: InkPoint[] = [];
  for (const event of events.slice(0, 3)) {
    if (!Number.isFinite(event.timeStamp) || event.timeStamp < now || event.timeStamp > now + 25) continue;
    const point = convert(event);
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    if (Math.hypot(point.x - last.x, point.y - last.y) > maxDistance) break;
    result.push({ ...point, p: last.p, tilt: last.tilt });
  }
  return result;
}
