import { describe, expect, it } from "vitest";
import { arrangeGratitude, gratitudeThoughts } from "./quietGratitude";

const empty = () => ({ now: Array(5).fill(""), notYet: Array(5).fill("") });

describe("single-session gratitude", () => {
  it("can alternate between hopes and gifts without switching lists", () => {
    const { lists } = arrangeGratitude(empty(), "Father, I thank You for coffee with Tish. I’m trusting You for steady work, and I’m grateful for Lilly’s laugh.");
    expect(lists.now).toEqual(["Coffee with Tish", "Lilly’s laugh", "", "", ""]);
    expect(lists.notYet).toEqual(["I’m trusting You for steady work", "", "", "", ""]);
  });

  it("sorts ordinary lists, including five things in each group in one pass", () => {
    const { lists, added } = arrangeGratitude(empty(), "Thank you for my wife, the kids, coffee, my home and health. I'm grateful in advance for time off, a helper, work, rest and opportunities.");
    expect(added).toBe(10);
    expect(lists.now).toEqual(["My wife", "The kids", "Coffee", "My home", "Health"]);
    expect(lists.notYet).toEqual(["Time off", "A helper", "Work", "Rest", "Opportunities"]);
  });

  it("handles speech without punctuation, preserves paired names and honors future wording", () => {
    expect(gratitudeThoughts("I'm grateful for Tish and the girls I am believing for my team and for a safe flight tomorrow")).toEqual([
      { group: "now", text: "Tish and the girls" },
      { group: "notYet", text: "I am believing for my team" },
      { group: "notYet", text: "A safe flight tomorrow" },
    ]);
  });

  it("also recognizes a longer list when speech returns no punctuation", () => {
    const { lists } = arrangeGratitude(empty(), "I'm thankful for my family and our home and work and I'm thankful in advance for rest and time off and good weather");
    expect(lists.now).toEqual(["My family", "Our home", "Work", "", ""]);
    expect(lists.notYet).toEqual(["Rest", "Time off", "Good weather", "", ""]);
  });

  it("preserves previous answers, keeps overflow and still fills the other list", () => {
    const saved = { ...empty(), now: ["Home", "Work", "", "Rest", "Faith"] };
    const sorted = arrangeGratitude(saved, "Now: my dog\nA warm meal\nAhead: time off");
    expect(sorted.lists.now).toEqual(["Home", "Work", "My dog", "Rest", "Faith"]);
    expect(saved.now[2]).toBe("");
    expect(sorted.extra).toEqual([{ group: "now", text: "A warm meal" }]);
    expect(sorted.lists.notYet[0]).toBe("Time off");
  });

  it("supports legacy numbered speech and avoids inventing missing entries", () => {
    expect(arrangeGratitude(empty(), "Number one our home next item room for $1,000 in savings").added).toBe(2);
    expect(arrangeGratitude(empty(), "   ").added).toBe(0);
    expect(gratitudeThoughts("Ahead: a new job\nNow: a day off")).toEqual([
      { group: "notYet", text: "A new job" }, { group: "now", text: "A day off" },
    ]);
  });
});
