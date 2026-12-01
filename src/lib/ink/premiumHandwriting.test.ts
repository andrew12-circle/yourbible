import { describe, expect, it } from "vitest";
import { refineInkPoints, sampleInkCurve, previewPredictedInk } from "./premiumHandwriting";
import type { InkPoint, InkStroke } from "./types";

const p = (x: number, y: number, pressure = 0.5): InkPoint => ({ x, y, p: pressure });

describe("premium handwriting", () => {
  it("refines more strongly by level and preserves original samples and endpoints", () => {
    const raw = [p(0,0), p(6,1), p(12,-1), p(18,1), p(24,0)];
    const copy = structuredClone(raw);
    expect(refineInkPoints(raw, "off")).toEqual(raw);
    const subtle = refineInkPoints(raw, "subtle"), enhanced = refineInkPoints(raw, "enhanced");
    expect(Math.abs(enhanced[2].y)).toBeLessThan(Math.abs(subtle[2].y));
    expect(enhanced[0]).toEqual(raw[0]);
    expect(enhanced.at(-1)).toEqual(raw.at(-1));
    expect(raw).toEqual(copy);
  });
  it("does not shift spacing along straight strokes or remove deliberate corners", () => {
    const straight = [p(0,0), p(1,0), p(60,0)];
    const corner = [p(0,0), p(8,12), p(16,0)];
    expect(refineInkPoints(straight,"enhanced")).toEqual(straight);
    expect(refineInkPoints(corner,"enhanced")).toEqual(corner);
    expect(sampleInkCurve(corner,"enhanced")).toContainEqual(corner[1]);
  });
  it("bounds correction and interpolates pressure and tilt without overshoot", () => {
    const points = [{...p(0,0,0.2),tilt:10},{...p(10,2,0.8),tilt:60},{...p(20,0,0.4),tilt:30}];
    const refined = refineInkPoints(points,"enhanced");
    const samples = sampleInkCurve(refined,"enhanced");
    expect(Math.hypot(refined[1].x-points[1].x,refined[1].y-points[1].y)).toBeLessThanOrEqual(2.4);
    expect(samples.length).toBeGreaterThan(points.length);
    expect(samples.every(s => s.p >= 0.2 && s.p <= 0.8 && s.tilt! >= 10 && s.tilt! <= 60)).toBe(true);
    expect(samples.at(-1)).toEqual(points.at(-1));
  });
  it("keeps predictions separate, bounded, and excludes eraser", () => {
    const stroke: InkStroke = {tool:"fineline",color:"#000000",size:4,points:[p(0,0),p(5,0)]};
    const events = [{timeStamp:110,clientX:10,clientY:0},{timeStamp:115,clientX:90,clientY:0}] as PointerEvent[];
    const convert = (e:PointerEvent) => p(e.clientX,e.clientY);
    const predicted = previewPredictedInk(stroke,events,100,convert,12);
    expect(predicted).toHaveLength(1);
    expect(stroke.points).toHaveLength(2);
    expect(previewPredictedInk({...stroke,tool:"eraser"},events,100,convert,12)).toEqual([]);
  });
});
