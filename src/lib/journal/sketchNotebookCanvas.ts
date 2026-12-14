import { canvasBackground, drawPaper, drawStroke } from "@/lib/journal/sketchCanvasDraw";
import { drawPetitionPaper } from "./petitionPaper";
import { encodeNotebookPng, type SketchNotebookDocument, type SketchNotebookPage } from "@/lib/journal/sketchNotebook";

export function createNotebookPage(width = 768, height = 1024): SketchNotebookPage {
  return {
    id: crypto.randomUUID(),
    strokes: [],
    paper: "legal",
    width: Math.max(1, width),
    height: Math.max(1, height),
  };
}

export function notebookHasContent(notebook: SketchNotebookDocument): boolean {
  return notebook.pages.some((page) => page.strokes.length > 0 || Boolean(page.backgroundImageDataUrl || page.templateId));
}

export function loadNotebookImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The saved notepad image could not be opened."));
    image.src = src;
  });
}

export function notebookBlobDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The saved notepad could not be read."));
    reader.readAsDataURL(blob);
  });
}

/** A familiar first-page cover, with the complete editable notebook inside the PNG. */
export async function exportNotebookFile(document: SketchNotebookDocument, filename?: string): Promise<File> {
  const page = document.pages[0];
  const scale = Math.min(2, 2048 / Math.max(page.width, page.height));
  const preview = window.document.createElement("canvas");
  preview.width = Math.max(1, Math.round(page.width * scale));
  preview.height = Math.max(1, Math.round(page.height * scale));
  const context = preview.getContext("2d");
  if (!context) throw new Error("The notepad preview could not be created.");
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.fillStyle = canvasBackground(page.paper, false);
  context.fillRect(0, 0, page.width, page.height);
  if (page.templateId) drawPetitionPaper(context, page.templateId, page.width, page.height);
  else drawPaper(context, page.paper, page.width, page.height, false);

  // Erasing affects the ink, including imported older handwritten pages, while
  // the notebook paper beneath it remains intact.
  const ink = window.document.createElement("canvas");
  ink.width = preview.width;
  ink.height = preview.height;
  const inkContext = ink.getContext("2d");
  if (!inkContext) throw new Error("The notepad ink could not be saved.");
  inkContext.setTransform(scale, 0, 0, scale, 0, 0);
  if (page.backgroundImageDataUrl) {
    const image = await loadNotebookImage(page.backgroundImageDataUrl);
    inkContext.drawImage(image, 0, 0, page.width, page.height);
  }
  for (const stroke of page.strokes) drawStroke(inkContext, stroke, false);
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.drawImage(ink, 0, 0);

  const previewBlob = await new Promise<Blob>((resolve, reject) => {
    preview.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The notepad preview could not be saved.")), "image/png");
  });
  const blob = await encodeNotebookPng(previewBlob, document);
  const name = (filename || `sketch-${crypto.randomUUID()}`).replace(/\.png$/i, "");
  return new File([blob], `${name}.png`, { type: "image/png" });
}
