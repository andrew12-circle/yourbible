import { describe, expect, it } from "vitest";
import { appendKingdomFaithPetitionTemplate, hasKingdomFaithPetitionTemplate, KINGDOM_FAITH_PETITION_TEMPLATE } from "./kingdomFaithPetition";

describe("Kingdom Faith Petition journal template", () => {
  it("inserts the full worksheet into a blank entry", () => {
    expect(appendKingdomFaithPetitionTemplate("")).toBe(KINGDOM_FAITH_PETITION_TEMPLATE);
    expect(hasKingdomFaithPetitionTemplate(KINGDOM_FAITH_PETITION_TEMPLATE)).toBe(true);
    expect(KINGDOM_FAITH_PETITION_TEMPLATE).toContain("SEED & GENEROSITY (OPTIONAL)");
    expect(KINGDOM_FAITH_PETITION_TEMPLATE).toContain("HARVEST, ANSWER & TESTIMONY");
  });

  it("preserves existing journal content and separates it from the worksheet", () => {
    const existing = "My prayer today.  ";
    expect(appendKingdomFaithPetitionTemplate(existing)).toBe(existing + "\n\n" + KINGDOM_FAITH_PETITION_TEMPLATE);
    expect(appendKingdomFaithPetitionTemplate("My notes\n")).toBe("My notes\n\n" + KINGDOM_FAITH_PETITION_TEMPLATE);
    expect(appendKingdomFaithPetitionTemplate("My notes\n\n")).toBe("My notes\n\n" + KINGDOM_FAITH_PETITION_TEMPLATE);
  });

  it("never inserts a second copy or overwrites a filled worksheet", () => {
    const filled = KINGDOM_FAITH_PETITION_TEMPLATE.replace("Amount or desired outcome:", "Amount or desired outcome: wisdom for a decision");
    expect(appendKingdomFaithPetitionTemplate(filled)).toBe(filled);
    expect(hasKingdomFaithPetitionTemplate("KINGDOM FAITH PETITION\r\nMy prayer")).toBe(true);
    expect(hasKingdomFaithPetitionTemplate("I studied the Kingdom Faith Petition today.")).toBe(false);
  });
});
