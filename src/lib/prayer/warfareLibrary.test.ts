import { describe, expect, it } from "vitest";
import { FINANCIAL_SCRIPTURE_COLLECTIONS, KINGDOM_FINANCE_STUDY, parsePrivatePrayerPack, WARFARE_PRAYERS, MAX_PRAYER_IMPORT_BYTES } from "./warfareLibrary";

describe("prayer library", () => {
  it("includes 20 original prayers and all 22 references from the supplied handout", () => {
    expect(WARFARE_PRAYERS).toHaveLength(20);
    expect(new Set(WARFARE_PRAYERS.map((p) => p.id)).size).toBe(20);
    expect(WARFARE_PRAYERS.every((p) => p.refs.length && p.prayer.length)).toBe(true);
    expect(FINANCIAL_SCRIPTURE_COLLECTIONS).toHaveLength(6);
    expect(FINANCIAL_SCRIPTURE_COLLECTIONS.flatMap((g) => g.refs)).toHaveLength(22);
    expect(KINGDOM_FINANCE_STUDY.map((g) => g.page)).toEqual([4, 11, 25, 28, 38, 40, 49, 52]);
  });
  it("validates private imports and discards unknown fields", () => {
    const input = { ...WARFARE_PRAYERS[0], ignored: "discard me" };
    expect(parsePrivatePrayerPack(JSON.stringify({ version: 1, prayers: [input] }))).toEqual([WARFARE_PRAYERS[0]]);
  });
  it.each([
    "{}",
    "{",
    JSON.stringify({ version: 2, prayers: WARFARE_PRAYERS }),
    JSON.stringify({ version: 1, prayers: [] }),
    JSON.stringify({ version: 1, prayers: [WARFARE_PRAYERS[0], WARFARE_PRAYERS[0]] }),
    JSON.stringify({ version: 1, prayers: [{ ...WARFARE_PRAYERS[0], topic: "unknown" }] }),
    JSON.stringify({ version: 1, prayers: [{ ...WARFARE_PRAYERS[0], prayer: "" }] }),
    JSON.stringify({ version: 1, prayers: [{ ...WARFARE_PRAYERS[0], refs: [null] }] }),
    " ".repeat(MAX_PRAYER_IMPORT_BYTES + 1),
  ])("rejects invalid private packs", (raw) => {
    expect(() => parsePrivatePrayerPack(raw)).toThrow();
  });
});
