import type { InkDrawTool, InkPoint, InkStroke } from "@/lib/ink/types";
import { isHandwritingRefinement } from "@/lib/ink/premiumHandwriting";
import { isHandwritingAlignment } from "@/lib/ink/handwritingAlignment";
import type { SketchDraftPaper } from "@/lib/journal/sketchDraft";
import { isPetitionPaperId, type PetitionPaperId } from "./petitionPaper";

/** A page keeps its original drawing dimensions so it can be fitted on another screen. */
export type SketchNotebookPage = {
  id: string;
  strokes: InkStroke[];
  paper: SketchDraftPaper;
  width: number;
  height: number;
  /** A legacy flat drawing, copied into the document rather than a temporary signed URL. */
  backgroundImageDataUrl?: string;
  /** Printed worksheet layer, separate from editable handwriting. */
  templateId?: PetitionPaperId;
};

export type SketchNotebookDocument = {
  version: 1;
  pages: SketchNotebookPage[];
  activePageId?: string;
};

export const MAX_NOTEBOOK_PAGES = 100;
const MAX_NOTEBOOK_BYTES = 32 * 1024 * 1024;
const MAX_PNG_BYTES = 64 * 1024 * 1024;
const MAX_TOTAL_POINTS = 1_000_000;
const MAX_TOTAL_STROKES = 50_000;
const MAX_PAGE_DIMENSION = 16_384;
const MAX_POINT_COORDINATE = MAX_PAGE_DIMENSION * 4;
const NOTEBOOK_KEYWORD = "yourbible:notepad";
const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const DRAW_TOOLS = new Set<InkDrawTool>(["pencil", "fineline", "fountain", "marker", "highlighter", "eraser"]);
const PAPERS = new Set<SketchDraftPaper>(["blank", "ruled", "legal", "graph", "dot"]);
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function boundedNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

/** Reject malformed documents in their entirety; never silently drop a user's pages or strokes. */
export function validateSketchNotebook(value: unknown): SketchNotebookDocument | null {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.pages)) return null;
  if (value.pages.length === 0 || value.pages.length > MAX_NOTEBOOK_PAGES) return null;

  let totalPoints = 0;
  let totalStrokes = 0;
  let totalBackgroundBytes = 0;
  const ids = new Set<string>();
  const pages: SketchNotebookPage[] = [];

  for (const candidate of value.pages) {
    if (!isRecord(candidate)) return null;
    const { id, width, height, paper, strokes, backgroundImageDataUrl, templateId } = candidate;
    if (templateId !== undefined && !isPetitionPaperId(templateId)) return null;
    if (typeof id !== "string" || id.length === 0 || id.length > 128 || ids.has(id)) return null;
    if (!boundedNumber(width, 1, MAX_PAGE_DIMENSION) || !boundedNumber(height, 1, MAX_PAGE_DIMENSION)) return null;
    if (typeof paper !== "string" || !PAPERS.has(paper as SketchDraftPaper) || !Array.isArray(strokes)) return null;
    totalStrokes += strokes.length;
    if (totalStrokes > MAX_TOTAL_STROKES) return null;
    ids.add(id);

    if (backgroundImageDataUrl !== undefined) {
      // Only embedded raster images are allowed. Remote URLs expire and could leak data on reopen.
      if (typeof backgroundImageDataUrl !== "string" ||
        !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(backgroundImageDataUrl)) return null;
      totalBackgroundBytes += backgroundImageDataUrl.length;
      if (totalBackgroundBytes > MAX_NOTEBOOK_BYTES) return null;
    }

    const normalizedStrokes: InkStroke[] = [];
    for (const candidateStroke of strokes) {
      if (!isRecord(candidateStroke)) return null;
      const { tool, color, size, points, refinement, handwritingAlignment } = candidateStroke;
      if (handwritingAlignment !== undefined && !isHandwritingAlignment(handwritingAlignment)) return null;
      if (refinement !== undefined && !isHandwritingRefinement(refinement)) return null;
      if (typeof tool !== "string" || !DRAW_TOOLS.has(tool as InkDrawTool)) return null;
      if (typeof color !== "string" || !/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(color)) return null;
      if (!boundedNumber(size, 0.1, 256) || !Array.isArray(points)) return null;
      totalPoints += points.length;
      if (totalPoints > MAX_TOTAL_POINTS) return null;
      const normalizedPoints: InkPoint[] = [];
      for (const point of points) {
        if (!isRecord(point) ||
          !boundedNumber(point.x, -MAX_POINT_COORDINATE, MAX_POINT_COORDINATE) ||
          !boundedNumber(point.y, -MAX_POINT_COORDINATE, MAX_POINT_COORDINATE) ||
          !boundedNumber(point.p, 0, 1) ||
          (point.tilt !== undefined && !boundedNumber(point.tilt, 0, 90))) return null;
        if (isHandwritingAlignment(handwritingAlignment) &&
          Math.abs((point.y - handwritingAlignment.anchorY) * (handwritingAlignment.scaleY - 1) + handwritingAlignment.offsetY) > 3.000001) return null;
        normalizedPoints.push({ x: point.x, y: point.y, p: point.p, ...(typeof point.tilt === "number" ? { tilt: point.tilt } : {}) });
      }
      normalizedStrokes.push({ tool: tool as InkDrawTool, color, size, points: normalizedPoints, ...(isHandwritingRefinement(refinement) ? { refinement } : {}), ...(isHandwritingAlignment(handwritingAlignment) ? { handwritingAlignment: { anchorY: handwritingAlignment.anchorY, scaleY: handwritingAlignment.scaleY, offsetY: handwritingAlignment.offsetY } } : {}) });
    }

    pages.push({
      id,
      width,
      height,
      paper: paper as SketchDraftPaper,
      strokes: normalizedStrokes,
      ...(isPetitionPaperId(templateId) ? { templateId } : {}),
      ...(typeof backgroundImageDataUrl === "string" ? { backgroundImageDataUrl } : {}),
    });
  }

  const { activePageId } = value;
  if (activePageId !== undefined && (typeof activePageId !== "string" || !ids.has(activePageId))) return null;
  return {
    version: 1,
    pages,
    ...(typeof activePageId === "string" ? { activePageId } : {}),
  };
}

type PngChunk = { type: string; start: number; dataStart: number; length: number; end: number };

function parsePng(bytes: Uint8Array): PngChunk[] | null {
  if (bytes.length < 33 || bytes.length > MAX_PNG_BYTES ||
    PNG_SIGNATURE.some((value, index) => bytes[index] !== value)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: PngChunk[] = [];
  let offset = PNG_SIGNATURE.length;
  let hasImageData = false;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const end = offset + 12 + length;
    if (end > bytes.length) return null;
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (!/^[A-Za-z]{4}$/.test(type)) return null;
    if (chunks.length === 0 && (type !== "IHDR" || length !== 13)) return null;
    if (type === "IDAT") hasImageData = true;
    chunks.push({ type, start: offset, dataStart: offset + 8, length, end });
    if (type === "IEND") return length === 0 && end === bytes.length && hasImageData ? chunks : null;
    offset = end;
  }
  return null;
}

function isNotebookChunk(bytes: Uint8Array, chunk: PngChunk): boolean {
  if (chunk.type !== "iTXt" || chunk.length <= NOTEBOOK_KEYWORD.length) return false;
  const start = chunk.dataStart;
  for (let i = 0; i < NOTEBOOK_KEYWORD.length; i++) {
    if (bytes[start + i] !== NOTEBOOK_KEYWORD.charCodeAt(i)) return false;
  }
  return bytes[start + NOTEBOOK_KEYWORD.length] === 0;
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < crcTable.length; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function makeNotebookChunk(document: SketchNotebookDocument): Uint8Array<ArrayBuffer> {
  const payload = encoder.encode(JSON.stringify(document));
  if (payload.byteLength > MAX_NOTEBOOK_BYTES) throw new Error("This notepad is too large to save as one file.");
  // iTXt: keyword, NUL, compression flag, compression method, empty language,
  // empty translated keyword, then uncompressed UTF-8 text.
  const header = encoder.encode(`${NOTEBOOK_KEYWORD}\0\0\0\0\0`);
  const chunk = new Uint8Array(12 + header.length + payload.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, header.length + payload.length);
  chunk.set(encoder.encode("iTXt"), 4);
  chunk.set(header, 8);
  chunk.set(payload, 8 + header.length);
  view.setUint32(chunk.length - 4, crc32(chunk.subarray(4, chunk.length - 4)));
  return chunk;
}

/** Keep a normal PNG preview, with every editable page stored inside the same durable file. */
export async function encodeNotebookPng(preview: Blob, document: SketchNotebookDocument): Promise<Blob> {
  const validated = validateSketchNotebook(document);
  if (!validated) throw new Error("The notepad contains an invalid page or stroke and could not be saved.");
  if (preview.size > MAX_PNG_BYTES) throw new Error("The notepad preview is too large to save.");
  const bytes = new Uint8Array(await preview.arrayBuffer());
  const chunks = parsePng(bytes);
  if (!chunks) throw new Error("The notepad preview could not be saved as a PNG.");
  const metadata = makeNotebookChunk(validated);
  const parts: BlobPart[] = [PNG_SIGNATURE];
  for (const chunk of chunks) {
    // Replace metadata on subsequent saves rather than growing the file indefinitely.
    if (isNotebookChunk(bytes, chunk)) continue;
    if (chunk.type === "IEND") parts.push(metadata);
    parts.push(bytes.slice(chunk.start, chunk.end));
  }
  const result = new Blob(parts, { type: "image/png" });
  if (result.size > MAX_PNG_BYTES) throw new Error("This notepad is too large to save as one file.");
  return result;
}

function decodeNotebookBytes(bytes: Uint8Array): SketchNotebookDocument | null {
  try {
    const chunks = parsePng(bytes);
    if (!chunks) return null;
    const notebookChunks = chunks.filter((chunk) => isNotebookChunk(bytes, chunk));
    if (notebookChunks.length !== 1) return null;
    const chunk = notebookChunks[0];
    if (chunk.length > MAX_NOTEBOOK_BYTES + NOTEBOOK_KEYWORD.length + 5) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (crc32(bytes.subarray(chunk.start + 4, chunk.end - 4)) !== view.getUint32(chunk.end - 4)) return null;
    const textStart = chunk.dataStart + NOTEBOOK_KEYWORD.length + 5;
    if (textStart >= chunk.end - 4) return null;
    for (let i = chunk.dataStart + NOTEBOOK_KEYWORD.length; i < textStart; i++) {
      // Version 1 writes only uncompressed text with empty language/translation fields.
      if (bytes[i] !== 0) return null;
    }
    return validateSketchNotebook(JSON.parse(decoder.decode(bytes.subarray(textStart, chunk.end - 4))));
  } catch {
    return null;
  }
}

/** Low-level inspection only. Use readNotebookPng when reopening an editable document. */
export async function decodeNotebookPng(blob: Blob): Promise<SketchNotebookDocument | null> {
  if (blob.size > MAX_PNG_BYTES) return null;
  try {
    return decodeNotebookBytes(new Uint8Array(await blob.arrayBuffer()));
  } catch {
    return null;
  }
}

function containsNotebookMarker(bytes: Uint8Array): boolean {
  // Search independently of chunk framing. A damaged length, terminator, or
  // truncated metadata block must not make a multipage notebook look like a
  // legacy single-page image and allow hidden pages to be overwritten.
  const marker = encoder.encode(NOTEBOOK_KEYWORD);
  for (let offset = bytes.indexOf(marker[0]); offset >= 0; offset = bytes.indexOf(marker[0], offset + 1)) {
    if (offset + marker.length > bytes.length) return false;
    let matches = true;
    for (let i = 1; i < marker.length; i++) {
      if (bytes[offset + i] !== marker[i]) {
        matches = false;
        break;
      }
    }
    if (matches) return true;
  }
  return false;
}

/**
 * Strict editor reader. Null means a genuine legacy PNG with no editable page
 * metadata. Recognized but damaged or newer notebook data always throws so the
 * editor can keep the saved file intact instead of silently flattening it.
 */
export async function readNotebookPng(blob: Blob): Promise<SketchNotebookDocument | null> {
  if (blob.size > MAX_PNG_BYTES) {
    throw new Error("This notepad is too large to open safely. Your saved pages have been kept intact.");
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const document = decodeNotebookBytes(bytes);
  if (document) return document;
  if (containsNotebookMarker(bytes)) {
    throw new Error("This notepad's editable pages could not be read. Your saved pages have been kept intact. Please try reopening it.");
  }
  return null;
}
