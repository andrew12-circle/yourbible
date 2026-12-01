import type { InkPoint } from "@/lib/ink/types";

/** Keep cleanup smaller than a pixel so small letters retain their shape. */
export const MAX_HANDWRITING_CLEANUP_PX = 0.7;

/** Preserve deliberate corners and reversals, including the point of a v or z. */
export function isHandwritingCorner(previous: InkPoint, point: InkPoint, next: InkPoint): boolean {
  const incomingX = point.x - previous.x;
  const incomingY = point.y - previous.y;
  const outgoingX = next.x - point.x;
  const outgoingY = next.y - point.y;
  const lengths = Math.hypot(incomingX, incomingY) * Math.hypot(outgoingX, outgoingY);
  if (lengths < 0.0001) return false;
  return (incomingX * outgoingX + incomingY * outgoingY) / lengths < 0.35;
}

/**
 * A light, bounded cleanup for display only. Raw samples remain the saved record.
 * The first and latest samples are untouched so ink starts and finishes at the tip.
 * This is a single linear pass; there is no recognition request or waiting period.
 */
export function smoothHandwritingPoints(points: readonly InkPoint[]): InkPoint[] {
  if (points.length < 3) return points.map((point) => ({ ...point }));

  return points.map((point, index) => {
    if (index === 0 || index === points.length - 1) return { ...point };
    const previous = points[index - 1];
    const next = points[index + 1];
    if (isHandwritingCorner(previous, point, next)) return { ...point };

    const correctionX = (previous.x + next.x - 2 * point.x) * 0.15;
    const correctionY = (previous.y + next.y - 2 * point.y) * 0.15;
    const displacement = Math.hypot(correctionX, correctionY);
    const correctionScale = displacement > MAX_HANDWRITING_CLEANUP_PX
      ? MAX_HANDWRITING_CLEANUP_PX / displacement
      : 1;

    return {
      x: point.x + correctionX * correctionScale,
      y: point.y + correctionY * correctionScale,
      p: Math.max(0, Math.min(1, previous.p * 0.15 + point.p * 0.7 + next.p * 0.15)),
    };
  });
}
