import { describe, expect, it, vi } from "vitest";
import type { InkStroke } from "@/lib/ink/types";
import { SketchInkCache } from "./sketchInkCache";

function stroke(x = 10): InkStroke {
  return { tool: "fineline", color: "#000000", size: 4, points: [{ x, y: 20, p: 0.9 }] };
}

function setup(strokes: InkStroke[] = [stroke()]) {
  const context = {
    save: vi.fn(), restore: vi.fn(), setTransform: vi.fn(), clearRect: vi.fn(), drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
  const canvas = { width: 0, height: 0, getContext: () => context } as unknown as HTMLCanvasElement;
  const renderStroke = vi.fn();
  const cache = new SketchInkCache(() => canvas, renderStroke);
  const frame = {
    pageId: "first", pixelWidth: 1536, pixelHeight: 2048, coordinateScale: 2,
    strokes, isNightMode: false, background: null, pageWidth: 768, pageHeight: 1024,
  };
  return { cache, canvas, context, renderStroke, frame };
}

describe("completed notepad ink cache", () => {
  it("does not replay a full page during pointer frames and draws only a newly completed stroke", () => {
    const { cache, renderStroke, frame, context } = setup(Array.from({ length: 1000 }, (_, i) => stroke(i)));
    cache.render(frame);
    expect(renderStroke).toHaveBeenCalledTimes(1000);
    renderStroke.mockClear();
    for (let i = 0; i < 120; i++) cache.render(frame);
    expect(renderStroke).not.toHaveBeenCalled();
    expect(context.clearRect).toHaveBeenCalledTimes(1);

    const completed = stroke(1001);
    frame.strokes.push(completed);
    cache.render(frame);
    expect(renderStroke).toHaveBeenCalledExactlyOnceWith(context, completed, false);
    expect(context.clearRect).toHaveBeenCalledTimes(1);
  });

  it("rebuilds after undo and treats a different replacement stroke as new ink", () => {
    const { cache, renderStroke, frame, context } = setup([stroke(10), stroke(20)]);
    cache.render(frame);
    renderStroke.mockClear();
    frame.strokes.pop();
    cache.render(frame);
    expect(renderStroke).toHaveBeenCalledExactlyOnceWith(context, frame.strokes[0], false);
    renderStroke.mockClear();
    frame.strokes[0] = stroke(30);
    cache.render(frame);
    expect(renderStroke).toHaveBeenCalledExactlyOnceWith(context, frame.strokes[0], false);
    expect(context.clearRect).toHaveBeenCalledTimes(3);
  });

  it("rebuilds for lasso replacements, page changes, resizing, and scale changes", () => {
    const { cache, renderStroke, frame } = setup([stroke(10), stroke(20)]);
    cache.render(frame);
    renderStroke.mockClear();
    const replaced = { ...frame, strokes: [frame.strokes[1]] };
    cache.render(replaced);
    expect(renderStroke).toHaveBeenCalledTimes(1);
    cache.render({ ...replaced, pageId: "second" });
    expect(renderStroke).toHaveBeenCalledTimes(2);
    cache.render({ ...replaced, pageId: "second", pixelWidth: 2048 });
    expect(renderStroke).toHaveBeenCalledTimes(3);
    cache.render({ ...replaced, pageId: "second", pixelWidth: 2048, coordinateScale: 1.5 });
    expect(renderStroke).toHaveBeenCalledTimes(4);
  });

  it("keeps a completed eraser in stroke order above the imported background", () => {
    const eraser = { ...stroke(30), tool: "eraser" as const };
    const { cache, renderStroke, frame, context } = setup([stroke(10), eraser, stroke(40)]);
    const background = { complete: true, naturalWidth: 768 } as HTMLImageElement;
    const imported = { ...frame, background };
    cache.render(imported);
    expect(context.drawImage).toHaveBeenCalledWith(background, 0, 0, 768, 1024);
    expect(renderStroke.mock.calls.map((call) => call[1])).toEqual(frame.strokes);
    expect(vi.mocked(context.drawImage).mock.invocationCallOrder[0])
      .toBeLessThan(renderStroke.mock.invocationCallOrder[0]);
    renderStroke.mockClear();
    cache.render(imported);
    expect(renderStroke).not.toHaveBeenCalled();
  });

  it("refreshes when the legacy background finishes loading and releases memory on close", () => {
    const { cache, canvas, context, renderStroke, frame } = setup();
    cache.render(frame);
    renderStroke.mockClear();
    const background = { complete: true, naturalWidth: 768 } as HTMLImageElement;
    cache.render({ ...frame, background });
    expect(context.drawImage).toHaveBeenCalledWith(background, 0, 0, 768, 1024);
    expect(renderStroke).toHaveBeenCalledTimes(1);
    cache.release();
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
    cache.render(frame);
    expect(renderStroke).toHaveBeenCalledTimes(2);
    expect(canvas.width).toBe(1536);
  });
});
