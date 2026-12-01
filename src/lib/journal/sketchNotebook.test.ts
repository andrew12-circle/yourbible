// @vitest-environment node
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { crc32 } from "node:zlib";
import {
  decodeNotebookPng,
  encodeNotebookPng,
  MAX_NOTEBOOK_PAGES,
  readNotebookPng,
  validateSketchNotebook,
  type SketchNotebookDocument,
} from "./sketchNotebook";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADUlEQVR4nGP4/5/hPwAH/QL+ppTFtAAAAABJRU5ErkJggg==",
  "base64",
);

function fixture(): SketchNotebookDocument {
  return {
    version: 1,
    pages: [
      {
        id: "page-one",
        width: 1024,
        height: 1366,
        paper: "legal",
        strokes: [
          { tool: "fineline", color: "#000000", size: 4, points: [{ x: 61, y: 80, p: 0.3 }, { x: 92, y: 101, p: 0.7 }] },
          { tool: "eraser", color: "#000000", size: 14, points: [{ x: 61, y: 80, p: 0.5 }] },
        ],
      },
      { id: "page-two", width: 1024, height: 1366, paper: "graph", strokes: [] },
    ],
    activePageId: "page-two",
  };
}

function chunks(bytes: Buffer) {
  const result: Array<{ type: string; start: number; end: number; dataStart: number }> = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const size = bytes.readUInt32BE(offset);
    result.push({ type: bytes.toString("ascii", offset + 4, offset + 8), start: offset, end: offset + size + 12, dataStart: offset + 8 });
    offset += size + 12;
  }
  return result;
}

describe("editable notepad PNG", () => {
  it("round-trips all pages, pressure, erasing, and the selected page in one image file", async () => {
    const original = fixture();
    const encoded = await encodeNotebookPng(new Blob([PNG], { type: "image/png" }), original);

    expect(encoded.type).toBe("image/png");
    expect(await decodeNotebookPng(encoded)).toEqual(original);
    expect(await readNotebookPng(encoded)).toEqual(original);

    // The image stream remains intact for ordinary PNG viewers and existing previews.
    const bytes = Buffer.from(await encoded.arrayBuffer());
    const imageParts = chunks(bytes).filter((chunk) => chunk.type !== "iTXt").map((chunk) => bytes.subarray(chunk.start, chunk.end));
    expect(Buffer.concat([bytes.subarray(0, 8), ...imageParts])).toEqual(PNG);
    expect(chunks(bytes).map((chunk) => chunk.type)).toEqual(["IHDR", "pHYs", "IDAT", "iTXt", "IEND"]);
    expect(await sharp(bytes).raw().toBuffer()).toEqual(Buffer.from([255, 255, 0, 255]));
  });

  it("round-trips reversible alignment without altering raw handwriting", async () => {
    const document = fixture();
    const stroke = document.pages[0].strokes[0];
    stroke.refinement = "natural";
    stroke.handwritingAlignment = { anchorY: 101, scaleY: 0.96, offsetY: -1 };
    const saved = await encodeNotebookPng(new Blob([PNG]), document);
    expect(await readNotebookPng(saved)).toEqual(document);
    stroke.handwritingAlignment.offsetY = 500;
    expect(validateSketchNotebook(document)).toBeNull();
  });

  it("replaces a prior notebook payload, including adding a page, without duplicating metadata", async () => {
    const initial = await encodeNotebookPng(new Blob([PNG]), fixture());
    const edited = fixture();
    edited.pages.push({ id: "page-three", width: 1366, height: 1024, paper: "legal", strokes: [] });
    edited.activePageId = "page-three";
    const saved = await encodeNotebookPng(initial, edited);
    const savedAgain = await encodeNotebookPng(saved, edited);

    expect(await decodeNotebookPng(savedAgain)).toEqual(edited);
    expect(savedAgain.size).toBe(saved.size);
    expect(chunks(Buffer.from(await savedAgain.arrayBuffer())).filter((chunk) => chunk.type === "iTXt")).toHaveLength(1);
  });

  it("keeps a legacy raster background self-contained when it is edited into a notebook", async () => {
    const document = fixture();
    document.pages[0].backgroundImageDataUrl = `data:image/png;base64,${PNG.toString("base64")}`;
    const saved = await encodeNotebookPng(new Blob([PNG]), document);
    expect((await decodeNotebookPng(saved))?.pages[0].backgroundImageDataUrl).toBe(document.pages[0].backgroundImageDataUrl);
  });

  it("leaves an ordinary saved PNG on the legacy image path", async () => {
    expect(await decodeNotebookPng(new Blob([PNG]))).toBeNull();
    expect(await readNotebookPng(new Blob([PNG]))).toBeNull();
    expect(await decodeNotebookPng(new Blob(["not a png"]))).toBeNull();
  });

  it("refuses a damaged metadata checksum or truncated chunk instead of restoring partial ink", async () => {
    const encoded = await encodeNotebookPng(new Blob([PNG]), fixture());
    const bytes = Buffer.from(await encoded.arrayBuffer());
    const metadata = chunks(bytes).find((chunk) => chunk.type === "iTXt")!;
    bytes[metadata.end - 5] ^= 1;
    expect(await decodeNotebookPng(new Blob([bytes]))).toBeNull();
    await expect(readNotebookPng(new Blob([bytes]))).rejects.toThrow("saved pages have been kept intact");

    const truncated = Buffer.from(await encoded.arrayBuffer());
    truncated.writeUInt32BE(0x7fffffff, metadata.start);
    expect(await decodeNotebookPng(new Blob([truncated]))).toBeNull();
    await expect(readNotebookPng(new Blob([truncated]))).rejects.toThrow("saved pages have been kept intact");
    await expect(encodeNotebookPng(new Blob([truncated]), fixture())).rejects.toThrow("PNG");
  });

  it("blocks unsupported notebook versions even with a valid PNG metadata checksum", async () => {
    const encoded = await encodeNotebookPng(new Blob([PNG]), fixture());
    const bytes = Buffer.from(await encoded.arrayBuffer());
    const metadata = chunks(bytes).find((chunk) => chunk.type === "iTXt")!;
    const versionKey = '"version":';
    const versionOffset = bytes.indexOf(versionKey, metadata.dataStart) + versionKey.length;
    bytes[versionOffset] = "2".charCodeAt(0);
    bytes.writeUInt32BE(crc32(bytes.subarray(metadata.start + 4, metadata.end - 4)), metadata.end - 4);

    expect(await decodeNotebookPng(new Blob([bytes]))).toBeNull();
    await expect(readNotebookPng(new Blob([bytes]))).rejects.toThrow("editable pages could not be read");
  });

  it("recognizes notebook data even when the metadata keyword terminator is damaged", async () => {
    const encoded = await encodeNotebookPng(new Blob([PNG]), fixture());
    const bytes = Buffer.from(await encoded.arrayBuffer());
    const markerOffset = bytes.indexOf("yourbible:notepad");
    bytes[markerOffset + "yourbible:notepad".length] = 255;
    await expect(readNotebookPng(new Blob([bytes]))).rejects.toThrow("saved pages have been kept intact");
    await expect(readNotebookPng(new Blob([bytes.subarray(0, markerOffset + "yourbible:notepad".length)]))).rejects.toThrow("saved pages have been kept intact");
  });

  it("refuses malformed stroke data, duplicate pages, and temporary or executable backgrounds", async () => {
    const nonFinite = fixture();
    nonFinite.pages[0].strokes[0].points[0].x = Number.NaN;
    expect(validateSketchNotebook(nonFinite)).toBeNull();
    await expect(encodeNotebookPng(new Blob([PNG]), nonFinite)).rejects.toThrow("invalid page or stroke");

    const duplicate = fixture();
    duplicate.pages[1].id = duplicate.pages[0].id;
    expect(validateSketchNotebook(duplicate)).toBeNull();

    for (const background of ["https://example.com/signed.png", "data:image/svg+xml;base64,PHN2Zy8+"]) {
      const remote = fixture();
      remote.pages[0].backgroundImageDataUrl = background;
      expect(validateSketchNotebook(remote)).toBeNull();
    }
    const invalidTool = fixture();
    Object.assign(invalidTool.pages[0].strokes[0], { tool: "__proto__" });
    expect(validateSketchNotebook(invalidTool)).toBeNull();
  });

  it("accepts a full-sized notebook and checks dimension, page, and selection limits", () => {
    const large = fixture();
    large.pages = Array.from({ length: MAX_NOTEBOOK_PAGES }, (_, index) => ({ id: `p-${index}`, width: 1024, height: 1366, paper: "legal", strokes: [] }));
    large.activePageId = "p-99";
    expect(validateSketchNotebook(large)?.pages).toHaveLength(MAX_NOTEBOOK_PAGES);
    large.pages.push({ ...large.pages[0], id: "extra" });
    expect(validateSketchNotebook(large)).toBeNull();

    const zeroDimensions = fixture();
    zeroDimensions.pages[0].width = 0;
    expect(validateSketchNotebook(zeroDimensions)).toBeNull();
    const missingSelection = fixture();
    missingSelection.activePageId = "missing";
    expect(validateSketchNotebook(missingSelection)).toBeNull();
  });
});
