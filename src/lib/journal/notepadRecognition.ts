import { supabase } from "@/integrations/supabase/client";
import { requireJournalCloudAi } from "./journalAiAccess";
import { readNotebookPng, type SketchNotebookPage } from "./sketchNotebook";
import { loadNotebookImage, notebookBlobDataUrl } from "./sketchNotebookCanvas";
import { drawStroke } from "./sketchCanvasDraw";
import { journalSketchStoragePath, refreshedSketchPreviewUrl } from "./sketchAsset";
import { getSignedPhotoUrl } from "./photos";

async function renderPage(page: SketchNotebookPage): Promise<string | null> {
  const ink = page.strokes.filter(s => s.tool !== "eraser");
  if (!ink.length && !page.backgroundImageDataUrl) return null;
  let left = page.width, top = page.height, right = 0, bottom = 0;
  if (page.backgroundImageDataUrl) { left = top = 0; right = page.width; bottom = page.height; }
  for (const stroke of ink) for (const point of stroke.points) {
    const margin = stroke.size * 2 + 16;
    left = Math.min(left, point.x - margin); top = Math.min(top, point.y - margin);
    right = Math.max(right, point.x + margin); bottom = Math.max(bottom, point.y + margin);
  }
  left = Math.max(0, left); top = Math.max(0, top);
  right = Math.min(page.width, right); bottom = Math.min(page.height, bottom);
  if (right <= left || bottom <= top) return null;
  const scale = Math.min(3, 1800 / Math.max(right - left, bottom - top));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil((right-left)*scale));
  canvas.height = Math.max(1, Math.ceil((bottom-top)*scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not prepare a handwriting page.");
  ctx.setTransform(scale, 0, 0, scale, -left*scale, -top*scale);
  if (page.backgroundImageDataUrl) ctx.drawImage(await loadNotebookImage(page.backgroundImageDataUrl), 0, 0, page.width, page.height);
  for (const stroke of page.strokes) drawStroke(ctx, stroke, false);
  ctx.resetTransform(); ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.9);
}

export async function recognizeNotepads(userId: string, entryId: string, paths: string[], progress: (message: string) => void, signal: AbortSignal) {
  const blocks: string[] = [];
  let attempted = 0, unreadable = 0;
  for (const [index, path] of [...new Set(paths)].entries()) {
    if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
    await requireJournalCloudAi(entryId, userId);
    journalSketchStoragePath(userId, entryId, path);
    const url = await getSignedPhotoUrl(path);
    if (!url) throw new Error("Could not open the saved handwriting.");
    const response = await fetch(refreshedSketchPreviewUrl(url) ?? url, { signal, cache: "no-store" });
    if (!response.ok) throw new Error("Could not load a saved notepad.");
    const blob = await response.blob();
    const notebook = await readNotebookPng(blob);
    let pages = notebook?.pages;
    if (!pages) {
      const image = await notebookBlobDataUrl(blob);
      const decoded = await loadNotebookImage(image);
      pages = [{ id: "legacy", width: decoded.naturalWidth, height: decoded.naturalHeight, paper: "blank", strokes: [], backgroundImageDataUrl: image }];
    }
    for (const [pageIndex, page] of pages.entries()) {
      if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
      progress("Notepad " + (index+1) + " · page " + (pageIndex+1) + " of " + pages.length);
      const image = await renderPage(page);
      if (!image) continue;
      await requireJournalCloudAi(entryId, userId);
      if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
      const { data, error } = await supabase.functions.invoke("journal-notepad-ocr", { body: { entry_id: entryId, storage_path: path, image } });
      if (error || !data?.ok || typeof data.text !== "string") throw new Error("Handwriting recognition is unavailable. Your original note is safe.");
      attempted++;
      const text = data.text.trim();
      if (text) blocks.push(text); else unreadable++;
    }
  }
  return { text: blocks.join("\n\n"), attempted, unreadable };
}
