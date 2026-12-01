import { describe, expect, it } from "vitest";
import {
  MAX_HANDWRITING_CLEANUP_PX,
  smoothHandwritingPoints,
} from "./handwritingSmoothing";
import { drawStroke, strokeWidth } from "./strokeRender";
import type { InkPoint, InkStroke } from "./types";

const point = (x: number, y: number, p = 0.5): InkPoint => ({ x, y, p });

describe("gentle handwriting cleanup", () => {
  it("reduces small zigzags without moving the first or latest pen sample", () => {
    const raw = [point(0, 0), point(3, 0.4), point(6, -0.4), point(9, 0.4), point(12, 0)];
    const original = structuredClone(raw);
    const cleaned = smoothHandwritingPoints(raw);
    expect(cleaned[0]).toEqual(raw[0]);
    expect(cleaned.at(-1)).toEqual(raw.at(-1));
    for (let i = 1; i < cleaned.length - 1; i++) {
      expect(Math.abs(cleaned[i].y)).toBeLessThan(Math.abs(raw[i].y));
    }
    expect(raw).toEqual(original);
  });

  it("keeps letter corners and reversals intact", () => {
    const corner = [point(0, 0), point(8, 12), point(16, 0)];
    const reversal = [point(0, 0), point(8, 0), point(2, 0)];
    expect(smoothHandwritingPoints(corner)).toEqual(corner);
    expect(smoothHandwritingPoints(reversal)).toEqual(reversal);
  });

  it("bounds cleanup even when pen events are far apart", () => {
    const raw = [point(0, 0, 0.2), point(1, 0, 0.9), point(100, 0, 0.2)];
    const cleaned = smoothHandwritingPoints(raw);
    expect(Math.hypot(cleaned[1].x - raw[1].x, cleaned[1].y - raw[1].y))
      .toBeCloseTo(MAX_HANDWRITING_CLEANUP_PX);
    expect(cleaned[1].p).toBeLessThan(raw[1].p);
    expect(cleaned[1].p).toBeGreaterThan(raw[0].p);
  });

  it("preserves dots and short strokes", () => {
    expect(smoothHandwritingPoints([])).toEqual([]);
    const dot = [point(10, 14, 0.7)];
    const short = [point(10, 14, 0.7), point(12, 16, 0.3)];
    expect(smoothHandwritingPoints(dot)).toEqual(dot);
    expect(smoothHandwritingPoints(short)).toEqual(short);
  });

  it("reduces high-pressure width variation without creating a pressure overshoot", () => {
    const raw = [0.9, 0.96, 0.89, 0.98, 0.9].map((pressure, i) => point(i * 4, 0, pressure));
    const cleaned = smoothHandwritingPoints(raw);
    const pen: InkStroke = { tool: "fineline", color: "#000000", size: 4, points: raw };
    const rawWidths = raw.map((sample) => strokeWidth(pen, sample.p));
    const cleanedWidths = cleaned.map((sample) => strokeWidth(pen, sample.p));
    const widthRange = (widths: number[]) => Math.max(...widths) - Math.min(...widths);
    expect(widthRange(cleanedWidths)).toBeLessThan(widthRange(rawWidths));
    for (const sample of cleaned) {
      expect(sample.p).toBeGreaterThanOrEqual(0.89);
      expect(sample.p).toBeLessThanOrEqual(0.98);
    }
  });
});

type Subpath = { start: number[]; end: number[]; via: number[][] };

function recordingContext() {
  const paths: Subpath[] = [];
  let current: Subpath = { start: [], end: [], via: [] };
  const context = {
    beginPath() { current = { start: [], end: [], via: [] }; },
    moveTo(x: number, y: number) { current.start = [x, y]; },
    lineTo(x: number, y: number) { current.end = [x, y]; current.via.push([x, y]); },
    quadraticCurveTo(_cx: number, _cy: number, x: number, y: number) { current.end = [x, y]; },
    stroke() { paths.push(current); },
  } as unknown as CanvasRenderingContext2D;
  return { context, paths };
}

const handwriting: InkStroke = {
  tool: "fineline",
  color: "#000000",
  size: 4,
  points: [point(0, 0), point(10, 0), point(20, 0), point(30, 0)],
};

describe("journal handwriting rendering", () => {
  it("connects every curve and finishes at the actual pen tip", () => {
    const { context, paths } = recordingContext();
    drawStroke(context, handwriting, { smoothHandwriting: true });
    expect(paths[0].start).toEqual([0, 0]);
    for (let i = 1; i < paths.length; i++) {
      expect(paths[i].start).toEqual(paths[i - 1].end);
    }
    expect(paths.at(-1)?.end).toEqual([30, 0]);
  });

  it("draws deliberate corners through the original vertex", () => {
    const { context, paths } = recordingContext();
    drawStroke(context, {
      ...handwriting,
      points: [point(0, 0), point(8, 12), point(16, 0)],
    }, { smoothHandwriting: true });
    expect(paths.flatMap((path) => path.via)).toContainEqual([8, 12]);
  });

  it.each(["eraser", "highlighter"] as const)("leaves %s behavior unchanged", (tool) => {
    const before = recordingContext();
    const after = recordingContext();
    const stroke = { ...handwriting, tool };
    drawStroke(before.context, stroke);
    drawStroke(after.context, stroke, { smoothHandwriting: true });
    expect(after.paths).toEqual(before.paths);
  });
});
