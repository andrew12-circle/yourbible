import { beforeEach, describe, expect, it, vi } from "vitest";
import { JournalSafetyDb } from "@/test/journalSafetyDb";
import { autosaveSketchPhoto } from "./sketchPhotos";

const h = vi.hoisted(() => ({ db: null as unknown as import("@/test/journalSafetyDb").JournalSafetyDb, upload: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: (table: string) => h.db.from(table),
  storage: { from: () => ({ upload: h.upload }) },
} }));

beforeEach(() => {
  h.db = new JournalSafetyDb();
  h.upload.mockReset().mockResolvedValue({ error: null });
});

describe("notepad updates", () => {
  it("edits the selected saved notepad without adding a second attachment", async () => {
    const path = "owner/entry/sketch-original-upload.png";
    h.db.rows.set("journal_photos", [{ id: "original", user_id: "owner", entry_id: "entry", storage_path: path }]);
    const file = new File(["updated pages"], "sketch-entry.png", { type: "image/png" });
    const saved = await autosaveSketchPhoto("owner", "entry", file, path);
    expect(saved).toEqual({ storage_path: path, photo_id: "original" });
    expect(h.upload).toHaveBeenCalledWith(path, file, expect.objectContaining({ upsert: true }));
    expect(h.db.rows.get("journal_photos")).toHaveLength(1);
    expect(h.db.calls.some((call) => call.action === "insert")).toBe(false);
  });

  it("refuses a selected file belonging to another entry before uploading", async () => {
    const file = new File(["pages"], "sketch-entry.png");
    await expect(autosaveSketchPhoto("owner", "entry", file, "owner/other/sketch-other.png")).rejects.toThrow("does not belong");
    expect(h.upload).not.toHaveBeenCalled();
  });
});
