/**
 * A reusable, editable journal worksheet based on the five-step Kingdom faith
 * teaching of Gary Keesee. This is an original synthesis, not a transcript.
 * Keep the template as ordinary journal text so existing save, edit, privacy,
 * and export behavior continues to apply.
 */
export const KINGDOM_FAITH_PETITION_TITLE = "Kingdom Faith Petition";

export const KINGDOM_FAITH_PETITION_SOURCE =
  "https://www.garykeesee.com/five-steps-to-release-the-kingdom-in-your-life";

export const KINGDOM_FAITH_PETITION_TEMPLATE = [
  "KINGDOM FAITH PETITION",
  "",
  "1. THE PETITION",
  "Date and time:",
  "What specifically am I asking the Father for?",
  "",
  "Amount or desired outcome:",
  "Requested date:",
  "Purpose — why am I asking?",
  "",
  "2. SCRIPTURE & FAITH",
  "Scriptures I am standing on (consider Mark 11:22–25, Philippians 4:6–7, 1 John 5:14–15):",
  "",
  "What do these passages actually say in context?",
  "",
  "What am I learning about God's character and promises?",
  "",
  "What would the desired outcome look like? Where do I need peace, encouragement or greater understanding?",
  "",
  "3. DISCERNMENT & AGREEMENT",
  "Holy Spirit, guide me in what to ask, how to act and whether to give.",
  "",
  "What impressions, ideas or questions came to mind as I prayed?",
  "",
  "How will I test these through Scripture, wise counsel and practical evidence?",
  "",
  "Prayer of agreement with my spouse or prayer partner, if applicable (Matthew 18:19–20):",
  "",
  "4. SEED & GENEROSITY (OPTIONAL)",
  "Read 2 Corinthians 8:12–13 and 9:6–10. Distinguish resources for essential needs (bread) from resources freely available to give (seed).",
  "",
  "Am I freely choosing to give, serve, wait, or not give at this time?",
  "",
  "If giving, what amount or act of service can I responsibly offer?",
  "Recipient or purpose:",
  "Date given or served, if applicable:",
  "Would I still choose this gift if my requested outcome were delayed or different?",
  "",
  "5. PRAYER, PETITION & THANKSGIVING",
  "Father, in Jesus' name, I bring my request before You. Thank You for hearing me. Give me wisdom, direction and peace as I trust You with the outcome.",
  "",
  "My personal prayer:",
  "",
  "What am I thankful for today?",
  "",
  "6. LISTENING & DIRECTION",
  "Holy Spirit, what should I notice, learn, change or do?",
  "",
  "Ideas or impressions to evaluate:",
  "",
  "What opportunities or existing resources can I use?",
  "",
  "7. ACTION & OBEDIENCE",
  "My next faithful, practical steps:",
  "",
  "Who should I contact or seek counsel from?",
  "",
  "When will I follow up?",
  "",
  "8. HARVEST, ANSWER & TESTIMONY",
  "Return to this same entry as the situation develops.",
  "",
  "Review date:",
  "What actually happened? Record partial, different, delayed or unanswered outcomes as well as answers.",
  "",
  "What did I learn? What will I do next?",
  "",
  "Thanksgiving and testimony:",
  "",
  "Study basis: Gary Keesee, 5 Steps to Release the Kingdom in Your Life (April 10, 2024). This worksheet is a devotional aid, not a guarantee of a particular result or deadline. Giving is voluntary.",
].join("\n");

export function hasKingdomFaithPetitionTemplate(body: string): boolean {
  return body.split(/\r?\n/).some((line) => line.trim() === "KINGDOM FAITH PETITION");
}

/** Preserve all existing prose and do not add a second copy on repeated clicks. */
export function appendKingdomFaithPetitionTemplate(body: string): string {
  if (hasKingdomFaithPetitionTemplate(body)) return body;
  if (!body.trim()) return KINGDOM_FAITH_PETITION_TEMPLATE;
  const separator = body.endsWith("\n\n") ? "" : body.endsWith("\n") ? "\n" : "\n\n";
  return body + separator + KINGDOM_FAITH_PETITION_TEMPLATE;
}
