import { PenLine, Trash2 } from "lucide-react";
import { isJournalSketchAsset } from "@/lib/journal/sketchPhotos";
import { cn } from "@/lib/utils";

export type JournalSketchPhoto = {
  id: string;
  storage_path: string;
  url?: string;
};

type Props = {
  sketches: JournalSketchPhoto[];
  onOpenSketch?: (sketch: JournalSketchPhoto) => void;
  onRemove?: (id: string, storage_path: string) => void;
  className?: string;
};

/** Full-width handwriting preview — reads like part of the entry, not a tiny attachment. */
export function JournalSketchInline({ sketches, onOpenSketch, onRemove, className }: Props) {
  if (sketches.length === 0) return null;

  return (
    <div className={cn("space-y-3", className)}>
      {sketches.map((sketch) => (
        <div
          key={sketch.id}
          className="group relative overflow-hidden rounded-xl border border-amber-200/70 bg-[#fff4b8] shadow-[0_1px_3px_rgba(0,0,0,0.06)]"
        >
          {onOpenSketch ? (
            <button
              type="button"
              onClick={() => onOpenSketch(sketch)}
              className="block w-full text-left"
              aria-label="Open notepad"
            >
              {sketch.url ? (
                <img
                  src={sketch.url}
                  alt="Notepad page preview"
                  className="w-full max-h-[min(72vh,640px)] object-contain"
                />
              ) : (
                <div className="flex min-h-[200px] items-center justify-center bg-muted/30 text-sm text-muted-foreground">
                  Notepad
                </div>
              )}
            </button>
          ) : sketch.url ? (
            <img
              src={sketch.url}
              alt="Notepad page preview"
              className="w-full max-h-[min(72vh,640px)] object-contain"
            />
          ) : (
            <div className="flex min-h-[200px] items-center justify-center bg-muted/30 text-sm text-muted-foreground">
              Notepad
            </div>
          )}
          <div className="flex items-center justify-between gap-2 border-t border-amber-200/70 px-3 py-2 text-[11px] text-slate-700">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <PenLine className="h-3.5 w-3.5" aria-hidden />
              Notepad
            </span>
            {onOpenSketch ? (
              <button
                type="button"
                onClick={() => onOpenSketch(sketch)}
                className="font-medium text-primary hover:underline"
              >
                Open notepad
              </button>
            ) : null}
          </div>
          {onRemove ? (
            <button
              type="button"
              onClick={() => onRemove(sketch.id, sketch.storage_path)}
              className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
              aria-label="Remove notepad"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function partitionJournalPhotos<T extends { storage_path: string }>(photos: T[]) {
  const sketches: T[] = [];
  const attachments: T[] = [];
  for (const photo of photos) {
    if (isJournalSketchAsset(photo.storage_path)) sketches.push(photo);
    else attachments.push(photo);
  }
  return { sketches, attachments };
}
