import { describe, expect, it } from "vitest";
import { createNotepadCapture, notepadDraftKey, journalHandwritingHref, mergeLibraryItems, type LibraryNotepad, type LibraryTypedNote } from "./notepadIdentity";
import { entryDisplayTitle, stripFailedSketchTranscription, shouldSuggestJournalTitle } from "./entryDisplay";

describe("notepad identity and catalog", () => {
  it("allocates independent entry, object and recovery IDs for every new capture", () => {
    const a = createNotepadCapture("owner", "journal"), b = createNotepadCapture("owner", "journal");
    expect(a.entryId).not.toBe(b.entryId);
    expect(a.storagePath).not.toBe(b.storagePath);
    expect(a.draftKey).not.toBe(b.draftKey);
    expect(notepadDraftKey("owner", a.entryId, a.storagePath)).toBe(a.draftKey);
    expect(() => notepadDraftKey("other", a.entryId, a.storagePath)).toThrow();
  });
  it("preserves the destination for direct journal capture", () => {
    expect(journalHandwritingHref("selected")).toContain("journalId=selected");
    expect(journalHandwritingHref()).toContain("destination=journal");
  });
  it("does not show a blank typed duplicate for a handwritten backing entry", () => {
    const note: LibraryNotepad = { kind:"handwritten", id:"photo", entryId:"entry", journalId:"notes", title:"Notepad", source:"Standalone note", linked:false, date:"2026-12-01", storagePath:"owner/entry/sketch-photo.png" };
    const typed: LibraryTypedNote = { kind:"typed", id:"entry", entryId:"entry", title:"Untitled", date:"2026-12-01", body:"" };
    expect(mergeLibraryItems([typed],[note,note])).toEqual([note]);
    expect(mergeLibraryItems([{...typed,body:"My typed reflection"}],[note])).toHaveLength(2);
  });
  it("keeps OCR errors out of titles and preserves authored text", () => {
    const body = "My reflection\n\n<!-- sketch-tx:abc -->\n---\n**From your sketch** (AI transcription)\n\nNo readable handwriting in this sketch.\n";
    expect(stripFailedSketchTranscription(body)).toBe("My reflection");
    expect(entryDisplayTitle({title:"No readable handwriting in this sketch.", photo_url:"owner/entry/sketch-a.png"})).toBe("Notepad");
    expect(shouldSuggestJournalTitle(null, "No readable handwriting in this sketch.")).toBe(false);
  });
});
