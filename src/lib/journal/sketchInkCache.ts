import type { InkStroke } from "@/lib/ink/types";
import { drawStroke } from "@/lib/journal/sketchCanvasDraw";

type InkCacheFrame = {
  pageId: string;
  pixelWidth: number;
  pixelHeight: number;
  /** Device pixel ratio multiplied by the notebook page's display scale. */
  coordinateScale: number;
  strokes: readonly InkStroke[];
  isNightMode: boolean;
  background: HTMLImageElement | null;
  pageWidth: number;
  pageHeight: number;
};

type StrokeRenderer = (ctx: CanvasRenderingContext2D, stroke: InkStroke, isNightMode: boolean) => void;

/**
 * Transparent bitmap of completed ink only. While the Pencil moves, the caller
 * copies this bitmap to a scratch layer and renders only the unfinished stroke.
 * An active eraser must operate on that scratch layer, never this cached bitmap
 * or the visible paper. Completed erasers become normal ordered cache strokes.
 *
 * Completed strokes are immutable. Append, undo, clear, replacement arrays,
 * page changes, canvas resizing and imported background changes are detected.
 * If a future editor mutates an existing stroke in place, call invalidate().
 */
export class SketchInkCache {
  private canvas: HTMLCanvasElement | null = null;
  private frame: InkCacheFrame | null = null;
  private drawnCount = 0;
  private lastDrawnStroke: InkStroke | undefined;

  constructor(
    private readonly createCanvas: () => HTMLCanvasElement = () => document.createElement("canvas"),
    private readonly renderStroke: StrokeRenderer = drawStroke,
  ) {}

  render(next: InkCacheFrame): HTMLCanvasElement | null {
    const canvas = this.canvas ?? (this.canvas = this.createCanvas());
    const context = canvas.getContext("2d");
    if (!context) return null;
    const previous = this.frame;
    const resized = canvas.width !== next.pixelWidth || canvas.height !== next.pixelHeight;
    const rebuild = resized || !previous ||
      previous.pageId !== next.pageId ||
      previous.coordinateScale !== next.coordinateScale ||
      previous.isNightMode !== next.isNightMode ||
      previous.background !== next.background ||
      previous.pageWidth !== next.pageWidth ||
      previous.pageHeight !== next.pageHeight ||
      previous.strokes !== next.strokes ||
      next.strokes.length < this.drawnCount ||
      (this.drawnCount > 0 && next.strokes[this.drawnCount - 1] !== this.lastDrawnStroke);

    if (!rebuild && next.strokes.length === this.drawnCount) return canvas;

    if (resized) {
      canvas.width = next.pixelWidth;
      canvas.height = next.pixelHeight;
    }
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalCompositeOperation = "source-over";
    if (rebuild) context.clearRect(0, 0, canvas.width, canvas.height);
    context.setTransform(next.coordinateScale, 0, 0, next.coordinateScale, 0, 0);
    if (rebuild && next.background?.complete && next.background.naturalWidth > 0) {
      context.drawImage(next.background, 0, 0, next.pageWidth, next.pageHeight);
    }
    for (let index = rebuild ? 0 : this.drawnCount; index < next.strokes.length; index++) {
      this.renderStroke(context, next.strokes[index], next.isNightMode);
    }
    context.restore();
    this.frame = { ...next };
    this.drawnCount = next.strokes.length;
    this.lastDrawnStroke = next.strokes[this.drawnCount - 1];
    return canvas;
  }

  invalidate() {
    this.frame = null;
    this.drawnCount = 0;
    this.lastDrawnStroke = undefined;
  }

  /** Free the extra high-resolution bitmap when the notepad closes. */
  release() {
    this.invalidate();
    if (this.canvas) {
      this.canvas.width = 0;
      this.canvas.height = 0;
      this.canvas = null;
    }
  }
}
