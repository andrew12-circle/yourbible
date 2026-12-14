import type { SketchNotebookDocument, SketchNotebookPage } from "./sketchNotebook";

/** Printed worksheet identifiers are persisted with the ink, not baked into it. */
export const PETITION_PAPER_IDS = ["kingdom-petition-1", "kingdom-petition-2", "kingdom-petition-3", "kingdom-petition-4"] as const;
export type PetitionPaperId = typeof PETITION_PAPER_IDS[number];

export function isPetitionPaperId(value: unknown): value is PetitionPaperId {
  return typeof value === "string" && (PETITION_PAPER_IDS as readonly string[]).includes(value);
}

type Prompt = { title: string; hint?: string; lines: number };
type Worksheet = { section: string; prompts: Prompt[] };

export const PETITION_WORKSHEETS: Record<PetitionPaperId, Worksheet> = {
  "kingdom-petition-1": {
    section: "Petition · Scripture & faith",
    prompts: [
      { title: "1. My specific petition", hint: "Date / time · exact request · desired amount or outcome", lines: 5 },
      { title: "Requested date and purpose", hint: "When am I asking for this, and why?", lines: 3 },
      { title: "2. Scriptures I am standing on", hint: "Mark 11:22–25 · Romans 4:20–21 · 1 John 5:14–15", lines: 5 },
      { title: "Faith and understanding", hint: "What do these passages say? What do I envision?", lines: 4 },
    ],
  },
  "kingdom-petition-2": {
    section: "Discernment · Agreement · Generosity",
    prompts: [
      { title: "3. Holy Spirit, guide my petition and my giving", hint: "What impressions arose? How can I test them?", lines: 5 },
      { title: "Prayer of agreement", hint: "With my spouse or prayer partner, if applicable · Matthew 18:19–20", lines: 4 },
      { title: "4. Seed and generosity (optional)", hint: "2 Corinthians 8:12–13; 9:6–10 · distinguish seed from bread", lines: 4 },
      { title: "My voluntary decision", hint: "Give, serve, wait or decline · amount / recipient / date", lines: 4 },
    ],
  },
  "kingdom-petition-3": {
    section: "Prayer · Thanksgiving · Listening",
    prompts: [
      { title: "5. Prayer, petition and thanksgiving", hint: "Philippians 4:6–7 · write your prayer to the Father", lines: 8 },
      { title: "What am I thankful for today?", lines: 3 },
      { title: "6. Holy Spirit, what should I notice or do?", hint: "James 1:5 · record ideas and impressions to evaluate", lines: 6 },
    ],
  },
  "kingdom-petition-4": {
    section: "Action · Answer · Testimony",
    prompts: [
      { title: "7. Action and obedience", hint: "James 2:17 · practical steps, people to contact, follow-up date", lines: 6 },
      { title: "8. Harvest, answer and testimony", hint: "Review date · what actually happened, including delays or different answers", lines: 7 },
      { title: "What did I learn? What comes next?", hint: "Thanksgiving and testimony · Psalm 103:2", lines: 4 },
    ],
  },
};

/** Add the full worksheet without deleting or changing existing written pages. */
export function insertPetitionPaper(
  notebook: SketchNotebookDocument,
  activeIndex: number,
  maxPages: number,
  newId: () => string,
): { notebook: SketchNotebookDocument; index: number } | null {
  const current = notebook.pages[activeIndex];
  if (!current) return null;
  const reuseBlank = notebook.pages.length === 1 && current.strokes.length === 0 && !current.backgroundImageDataUrl && !current.templateId;
  if (notebook.pages.length + PETITION_PAPER_IDS.length - Number(reuseBlank) > maxPages) return null;
  const pages: SketchNotebookPage[] = PETITION_PAPER_IDS.map((templateId) => ({
    id: newId(), width: 768, height: 1024, paper: "blank", strokes: [], templateId,
  }));
  const index = reuseBlank ? 0 : activeIndex + 1;
  const nextPages = reuseBlank ? pages : [...notebook.pages.slice(0, index), ...pages, ...notebook.pages.slice(index)];
  return { notebook: { ...notebook, pages: nextPages, activePageId: pages[0].id }, index };
}

/** Paint a non-erasable paper layer in the same logical coordinates as Pencil ink. */
export function drawPetitionPaper(ctx: CanvasRenderingContext2D, id: PetitionPaperId, width: number, height: number) {
  const sheet = PETITION_WORKSHEETS[id];
  const pageNumber = PETITION_PAPER_IDS.indexOf(id) + 1;
  ctx.save();
  ctx.scale(width / 768, height / 1024);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 768, 1024);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#24466a";
  ctx.font = "600 13px sans-serif";
  ctx.fillText("YOUR BIBLE  /  GUIDED PRAYER", 46, 35);
  ctx.fillStyle = "#172b45";
  ctx.font = "bold 31px Georgia, serif";
  ctx.fillText("Kingdom Faith Petition", 46, 75);
  ctx.fillStyle = "#536779";
  ctx.font = "16px sans-serif";
  ctx.fillText(sheet.section, 46, 103);
  ctx.textAlign = "right";
  ctx.fillText(String(pageNumber) + " / 4", 722, 35);
  ctx.textAlign = "left";
  ctx.strokeStyle = "#aac3d9";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(46, 119); ctx.lineTo(722, 119); ctx.stroke();
  let y = 147;
  for (const prompt of sheet.prompts) {
    ctx.fillStyle = "#172b45";
    ctx.font = "600 19px sans-serif";
    ctx.fillText(prompt.title, 46, y, 676);
    if (prompt.hint) {
      ctx.fillStyle = "#526579";
      ctx.font = "13px sans-serif";
      ctx.fillText(prompt.hint, 46, y + 21, 676);
      y += 21;
    }
    ctx.strokeStyle = "#bdcbd8";
    ctx.beginPath();
    for (let i = 0; i < prompt.lines; i++) {
      y += 30;
      ctx.moveTo(46, y);
      ctx.lineTo(722, y);
    }
    ctx.stroke();
    y += 30;
  }
  ctx.fillStyle = "#526579";
  ctx.font = "12px sans-serif";
  ctx.fillText("Based on Gary Keesee's five-step teaching · Giving is voluntary; timing is a request, not a guarantee.", 46, 987, 676);
  ctx.restore();
}
