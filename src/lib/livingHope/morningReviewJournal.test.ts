import { describe, expect, it } from "vitest";
import { buildMorningReviewJournalContent, morningReviewTag } from "@/lib/livingHope/morningReviewJournal";
import { emptyWorkbook } from "@/lib/livingHope/workbookTypes";

describe("buildMorningReviewJournalContent", () => {
  it("builds sections from workbook and touches", () => {
    const wb = emptyWorkbook();
    wb.manifesto = [{ id: "m1", text: "I am submitted to God." }];
    wb.stories = [{ id: "s1", text: "Walking into the office with peace." }];
    wb.vision_headline = "Seven figures, clean structure.";
    wb.metrics = [{ id: "met1", label: "Revenue", unit: "USD" }];
    wb.routine = [
      { id: "r1", label: "Morning walk" },
      { id: "r2", label: "Read letter" },
    ];

    const { title, body, summary, verseRefs } = buildMorningReviewJournalContent({
      reviewDate: "2026-06-11",
      surrenderNote: "Father, not my will but Yours.",
      connectionNotes: {
        worship_note: "You are sovereign.",
        thanksgiving_now: ["Salvation", "Family", "", "", ""],
        thanksgiving_not_yet: ["Seven figures", "", "", "", ""],
        prayer_note: "Guide my business today.",
        conversation_entry_id: "conv-entry-1",
        scripture_ref: "James 1:5",
        daily_bread: {
          requestId: "request-1", requestTitle: "Work provision", scriptureRefs: ["Philippians 4:19"],
          prayer: "Provide work for our household.", action: "Call the realtor",
        },
        scripture_reflection: "Wisdom for today's decisions.",
        story_recall: "**Story:** Walking into the office with peace.\n\n**Scene:** I'm at the door.",
        covering_note: "I cover my home and business in Your blood.",
        daily_assignment: {
          spiritual: "Read James 1 at lunch",
          health: "Walk 20 minutes after lunch",
          family: "Finish closet",
          business: "Fix outage",
          mustDo: "Call the borrower",
          avoid: "Reactive inbox checking",
        },
      },
      visionRecall: "I see the dashboard green.",
      goalTouches: [
        { goal_id: "g1", vivid_recall: "Team aligned", obedience_step: "Send one email" },
      ],
      manifestoIndex: 0,
      storyIndex: 0,
      metricValues: { met1: "12000" },
      routineChecks: { r1: true, r2: false },
      workbook: wb,
      goals: [
        {
          id: "g1",
          user_id: "u",
          letter_id: null,
          title: "Launch product",
          domain: "business",
          vivid_detail: null,
          target_metric: "$10k MRR",
          steps: [],
          scripture_refs: ["Prov 16:3"],
          sort_order: 0,
          status: "active",
          parent_goal_id: null,
          created_at: "",
          updated_at: "",
        },
      ],
    });

    expect(title).toContain("Morning formula");
    expect(body).toContain("You are sovereign.");
    expect(body).toContain("Thankful now");
    expect(body).toContain("Salvation");
    expect(body).toContain("Seven figures");
    expect(body).toContain("Today's assignment");
    expect(body).toContain("Walk 20 minutes");
    expect(body).toContain("Fix outage");
    expect(body).toContain("The one thing:** Call the borrower");
    expect(body).toContain("## Daily Bread");
    expect(body).toContain("Work provision");
    expect(body).toContain("Provide work for our household.");
    expect(body).toContain("Daily Bread action:** Call the realtor");
    expect(body).toContain("I am submitted to God.");
    expect(body).toContain("Walking into the office");
    expect(body).toContain("I'm at the door.");
    expect(body).toContain("Launch product");
    expect(body).toContain("Obedience step");
    expect(body).toContain("Revenue");
    expect(body).toContain("Father, not my will");
    expect(body).toContain("[[entry:conv-entry-1]]");
    expect(body).toContain("Wisdom for today's decisions.");
    expect(body).toContain("I cover my home");
    expect(body).toContain("Daily routine");
    expect(body).toContain("[x] Morning walk");
    expect(body).toContain("[ ] Read letter");
    expect(summary).toContain("dashboard green");
    expect(verseRefs).toContain("James 1:5");
    expect(verseRefs).toContain("Philippians 4:19");
    expect(verseRefs).toContain("Rom 12:2");
    expect(verseRefs).toContain("Prov 16:3");
  });

  it("uses stable tag for idempotent lookup", () => {
    expect(morningReviewTag("2026-06-11")).toBe("lh-review:2026-06-11");
  });
});
