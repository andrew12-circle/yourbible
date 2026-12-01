import { describe, expect, it } from "vitest";
import { alignCompletedHandwriting, applyHandwritingAlignment, isHandwritingAlignment } from "./handwritingAlignment";
import type { InkStroke } from "./types";

// A letter-like closed loop, not a straight line.
function letter(x:number, bottom=100, height=18): InkStroke {
  return {tool:"fineline",color:"#000000",size:4,refinement:"natural",points:[
    {x:x+5,y:bottom-height,p:0.5},{x,y:bottom-height/2,p:0.5},
    {x:x+5,y:bottom,p:0.5},{x:x+10,y:bottom-height/2,p:0.5},
    {x:x+5,y:bottom-height,p:0.5},
  ]};
}
const peers = () => [letter(0),letter(15),letter(30)];

describe("local handwriting alignment", () => {
  it("gently aligns similar nearby letters on completion, retaining raw ink", () => {
    const raw = letter(45,104,20);
    const saved = structuredClone(raw);
    const corrected = alignCompletedHandwriting(raw,peers());
    expect(corrected.handwritingAlignment).toBeDefined();
    expect(isHandwritingAlignment(corrected.handwritingAlignment)).toBe(true);
    expect(corrected.points).toEqual(saved.points);
    expect(raw).toEqual(saved);
    const visible = applyHandwritingAlignment(corrected);
    const bottom = Math.max(...visible.map(p=>p.y));
    const height = bottom-Math.min(...visible.map(p=>p.y));
    expect(bottom).toBeLessThan(104);
    expect(bottom).toBeGreaterThan(100);
    expect(height).toBeLessThan(20);
    expect(height).toBeGreaterThan(18);
    expect(Math.max(...visible.map((p,i)=>Math.abs(p.y-raw.points[i].y)))).toBeLessThanOrEqual(3);
    expect(applyHandwritingAlignment({...corrected,refinement:"off"})).toEqual(raw.points);
  });
  it("uses the strength setting and requires at least three consistent neighbors", () => {
    const raw = letter(45,104,20);
    expect(alignCompletedHandwriting(raw,peers().slice(1))).toBe(raw);
    const subtle = alignCompletedHandwriting({...raw,refinement:"subtle"},peers());
    const enhanced = alignCompletedHandwriting({...raw,refinement:"enhanced"},peers());
    expect(Math.abs(enhanced.handwritingAlignment!.offsetY)).toBeGreaterThan(Math.abs(subtle.handwritingAlignment!.offsetY));
    const off = {...raw,refinement:"off"} as const;
    expect(alignCompletedHandwriting(off,peers())).toBe(off);
  });
  it("leaves new lines, tall letters, ambiguous overlaps, drawings and erased context alone", () => {
    const examples = [letter(45,132),letter(45,100,35),letter(35,104,20),
      {...letter(45),tool:"marker" as const}, {...letter(45),points:[{x:45,y:80,p:0.5},{x:55,y:100,p:0.5}]}];
    for (const stroke of examples) expect(alignCompletedHandwriting(stroke,peers())).toBe(stroke);
    const afterErase = letter(45,104,20);
    expect(alignCompletedHandwriting(afterErase,[...peers(),{...letter(40),tool:"eraser"}])).toBe(afterErase);
  });
  it("preserves a nearby dot by sharing an unambiguous corrected letter's transform", () => {
    const parent = alignCompletedHandwriting(letter(45,104,20),peers());
    const dot: InkStroke = {...parent,handwritingAlignment:undefined,points:[{x:50,y:80,p:0.5}]};
    const corrected = alignCompletedHandwriting(dot,[...peers(),parent]);
    expect(corrected.handwritingAlignment).toEqual(parent.handwritingAlignment);
    expect(corrected.points).toEqual(dot.points);
  });
  it("does not accept unsafe transform metadata", () => {
    expect(isHandwritingAlignment({anchorY:0,scaleY:1.4,offsetY:0})).toBe(false);
    expect(isHandwritingAlignment({anchorY:NaN,scaleY:1,offsetY:0})).toBe(false);
    expect(isHandwritingAlignment({anchorY:0,scaleY:1,offsetY:20})).toBe(false);
  });
});
