import type { HandwritingAlignment, InkPoint, InkStroke } from "./types";

const LEVELS = {
  subtle: { blend: 0.22, move: 0.6, scale: 0.025 },
  natural: { blend: 0.38, move: 1.25, scale: 0.05 },
  enhanced: { blend: 0.55, move: 2, scale: 0.08 },
} as const;
const MAX_NEIGHBORS = 16;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
type Bounds = { left: number; right: number; top: number; bottom: number; width: number; height: number };

function bounds(points: readonly InkPoint[]): Bounds | null {
  if (!points.length) return null;
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const { x, y } of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  return { left, right, top, bottom, width: right-left, height: bottom-top };
}

export function applyHandwritingAlignment(stroke: InkStroke): readonly InkPoint[] {
  const a = stroke.handwritingAlignment;
  if (!a || !stroke.refinement || stroke.refinement === "off") return stroke.points;
  return stroke.points.map(p => ({
    ...p, y: a.anchorY + (p.y - a.anchorY) * a.scaleY + a.offsetY,
  }));
}

export function isHandwritingAlignment(value: unknown): value is HandwritingAlignment {
  if (!value || typeof value !== "object") return false;
  const a = value as Partial<HandwritingAlignment>;
  return typeof a.anchorY === "number" && Number.isFinite(a.anchorY) && Math.abs(a.anchorY) <= 65_536 &&
    typeof a.scaleY === "number" && Number.isFinite(a.scaleY) && a.scaleY >= 0.92 && a.scaleY <= 1.08 &&
    typeof a.offsetY === "number" && Number.isFinite(a.offsetY) && Math.abs(a.offsetY) <= 2;
}

/** Reject strokes that are too tall, tiny, flat, long, or line-like to be
 * reliable examples of ordinary letter bodies. This is geometric, not OCR. */
function looksLikeBody(stroke: InkStroke, b: Bounds): boolean {
  if (stroke.points.length < 4 || stroke.size > 8 || b.height < 8 || b.height > 38 ||
      b.width < 3 || b.width > 2.8*b.height || b.width > 76) return false;
  const first = stroke.points[0], last = stroke.points[stroke.points.length-1];
  let length = 0;
  for (let i = 1; i < stroke.points.length; i++) {
    length += Math.hypot(stroke.points[i].x-stroke.points[i-1].x, stroke.points[i].y-stroke.points[i-1].y);
  }
  return length > Math.hypot(last.x-first.x,last.y-first.y)*1.18 &&
    length > Math.hypot(b.width,b.height)*1.15;
}

function median(values: number[]) {
  const a = [...values].sort((x,y) => x-y);
  const i = Math.floor(a.length/2);
  return a.length%2 ? a[i] : (a[i-1]+a[i])/2;
}

function isPen(stroke: InkStroke) {
  return stroke.tool === "fineline" || stroke.tool === "fountain" || stroke.tool === "pencil";
}

function sameInk(a: InkStroke, b: InkStroke) {
  return a.tool === b.tool && a.color === b.color && Math.abs(a.size-b.size) < 0.01 &&
    Boolean(b.refinement && b.refinement !== "off");
}

/**
 * On lift, use only nearby, earlier, comparable letter-body strokes.
 * Corrections are bounded and never modify existing strokes or raw coordinates.
 * Skip ambiguous connected ink, drawings, new lines, large/short strokes, and
 * references before erasing or a tool change. No forced snapping to paper lines.
 */
export function alignCompletedHandwriting(stroke: InkStroke, previous: readonly InkStroke[]): InkStroke {
  const level = stroke.refinement;
  if (!level || level === "off" || !isPen(stroke) || stroke.handwritingAlignment) return stroke;
  const current = bounds(stroke.points);
  if (!current) return stroke;
  const { blend, move, scale } = LEVELS[level];
  const peers: Bounds[] = [];
  // A delayed dot/crossbar may belong to a previously corrected body. Only
  // inherit the transform for a single unambiguous nearby body and a small mark.
  const attachments: InkStroke[] = [];
  let ambiguous = false;
  const isBody = looksLikeBody(stroke, current);
  for (let i = previous.length-1; i >= Math.max(0,previous.length-MAX_NEIGHBORS); i--) {
    const candidate = previous[i];
    if (!sameInk(stroke,candidate)) break;
    const raw = bounds(candidate.points);
    if (!raw) continue;
    const gapX = Math.max(0, current.left-raw.right, raw.left-current.right);
    const gapY = Math.max(0, current.top-raw.bottom, raw.top-current.bottom);
    const xOverlap = Math.min(current.right,raw.right)-Math.max(current.left,raw.left);
    const body = looksLikeBody(candidate,raw);
    if (body && gapX <= 1.5 && gapY <= 12 &&
        (xOverlap >= 0 || gapY <= 1.5)) {
      ambiguous = true;
      if (!isBody && current.height <= raw.height*0.45 && current.width <= raw.width+4 &&
          current.right >= raw.left-1.5 && current.left <= raw.right+1.5 &&
          current.bottom >= raw.top-12 && current.top <= raw.bottom+1) {
        attachments.push(candidate);
      }
      continue;
    }
    if (!isBody || !body || raw.right > current.left-1.5) continue;
    if (gapX > Math.max(26, current.height*3.5)) continue;
    // Keep neighboring line/descender/ascender differences intact.
    if (Math.abs(raw.bottom-current.bottom) > Math.min(6, current.height*0.28) ||
        Math.abs(raw.top-current.top) > Math.min(7, current.height*0.32) ||
        raw.height < current.height*0.78 || raw.height > current.height*1.25) continue;
    const display = bounds(applyHandwritingAlignment(candidate));
    if (display) peers.push(display);
    if (peers.length >= 5) break;
  }
  if (!isBody) {
    if (attachments.length !== 1 || !attachments[0].handwritingAlignment) return stroke;
    const a = attachments[0].handwritingAlignment;
    // Apply the parent's exact small affine mapping to a mark only if the
    // maximum displacement stays inside the same strict pixel budget.
    const displacement = (y: number) => (y-a.anchorY)*(a.scaleY-1)+a.offsetY;
    if (Math.max(Math.abs(displacement(current.top)),Math.abs(displacement(current.bottom))) > 3) return stroke;
    return { ...stroke, handwritingAlignment: { ...a } };
  }
  if (ambiguous || peers.length < 3) return stroke;
  const targetBase = median(peers.map(p => p.bottom));
  const targetHeight = median(peers.map(p => p.height));
  // Do not try to normalize when the neighbors themselves disagree.
  if (peers.filter(p => Math.abs(p.bottom-targetBase) <= 3 &&
      Math.abs(p.height-targetHeight) <= Math.max(2,targetHeight*0.18)).length < 3) return stroke;
  const offsetY = clamp((targetBase-current.bottom)*blend,-move,move);
  const scaleY = 1+clamp((targetHeight/current.height-1)*blend,-scale,scale);
  if (Math.abs(offsetY) < 0.08 && Math.abs(scaleY-1) < 0.005) return stroke;
  const topShift = offsetY-current.height*(scaleY-1);
  // A strict overall displacement limit avoids visibly jumping letters.
  const limiter = Math.min(1,3/Math.max(0.001,Math.abs(topShift),Math.abs(offsetY)));
  return {
    ...stroke,
    handwritingAlignment: {
      anchorY: current.bottom,
      scaleY: 1+(scaleY-1)*limiter,
      offsetY: offsetY*limiter,
    },
  };
}
