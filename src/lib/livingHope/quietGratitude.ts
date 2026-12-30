import type { ThanksgivingLists } from "./morningRitual";

type Group = keyof ThanksgivingLists;
export type GratitudeThought = { group: Group; text: string };

const prayerStart = /(?:^|[.!?]\s+)(?:dear\s+)?(?:father|lord|god|jesus|heavenly father)\b[ ,]+(?=(?:i\b|thank|we\b))/gi;
const gift = /^(?:(?:i(?:['’]m| am)|we(?:['’]re| are))\s+)?(?:also\s+)?(?:(?:thankful|grateful)\b|thank (?:you|god)\b|thanks\b)(?:\s+(?:right now|today|now))?\s+(?:for\s+)?/i;
const future = /\b(?:in advance|ahead|future|tomorrow|next (?:week|month|year)|not yet|yet to come|someday|one day|will (?:be|have|come)|going to|(?:i|we) (?:hope|pray|believe|trust)|hoping|looking forward|believing|praying for|trusting (?:you|god|the lord|for))\b/i;
const now = /\b(?:already|right now|today|this morning|yesterday|last (?:night|week|year))\b/i;
const heading = /^(?:and |for )?(right now|now|today|what i have|what['’]s ahead|ahead|later|in advance|the future|my hopes)(?:[,: ]+|$)/i;

/** Parse locally. Carry the speaker's time frame through a list, resetting at a new cue.
 * The review screen retains the original so a mistaken split can always be corrected. */
export function gratitudeThoughts(source: string): GratitudeThought[] {
  const phrases = source
    .replace(prayerStart, "\n")
    .replace(/\b(?:i|we) thank (you|god)\b/gi, "thank $1")
    .replace(/^\s*\d+[.)]\s+/gm, "\n")
    .replace(/\b(?:next (?:item|one)|number (?:one|two|three|four|five|[1-5]))\b[.:,]?/gi, "\n")
    .replace(/\s+(?:and\s+)?(?=(?:(?:i(?:['’]m| am)|we(?:['’]re| are))\s+(?:also\s+)?(?:thankful|grateful|praying|trusting|believing|hoping|looking forward)|(?:i|we) (?:hope|pray|trust|believe)|thank you for|thank god for|thanks for|for what['’]s ahead)\b)/gi, "\n")
    .replace(/\s+and\s+(?=(?:for|thankful|grateful|in advance|right now|now|later|ahead|today)\b)/gi, "\n")
    .split(/(?:[\n;]+|[.!?]+(?:\s+|$))/);
  const result: GratitudeThought[] = [];
  let group: Group = "now";
  for (const phrase of phrases) {
    const clean = phrase.trim().replace(/^(?:and|also)\s+/i, "");
    // Many speech engines emit no punctuation. Leave simple pairs together, but
    // also recognize longer enumeration in one breath ("home and health and work").
    const parts = clean.split(/,(?!\d)/);
    const tail = parts[parts.length - 1] ?? "";
    const joined = tail.split(/\s+and\s+/i);
    if (parts.length > 1 || joined.length > 2) parts.splice(parts.length - 1, 1, ...joined);
    for (const part of parts) {
      let text = part.trim().replace(/^(?:and|also)\s+/i, "");
      const label = text.match(heading);
      if (label) {
        group = /^(?:right now|now|today|what i have)$/i.test(label[1]) ? "now" : "notYet";
        text = text.slice(label[0].length);
      } else if (future.test(text)) group = "notYet";
      else if (now.test(text) || gift.test(text)) group = "now";
      text = text.replace(gift, "").replace(/^(?:in advance\s+)?for\s+/i, "").trim();
      if (!text) continue;
      result.push({ group, text: text[0].toUpperCase() + text.slice(1) });
    }
  }
  return result;
}

/** Only write into empty places. Never change an existing answer to fit a new one. */
export function arrangeGratitude(current: ThanksgivingLists, source: string) {
  const lists = { now: [...current.now], notYet: [...current.notYet] };
  const extra: GratitudeThought[] = [];
  let added = 0;
  for (const thought of gratitudeThoughts(source)) {
    const target = lists[thought.group];
    const slot = target.findIndex(item => !item.trim());
    if (slot < 0) extra.push(thought);
    else {
      target[slot] = thought.text;
      added++;
    }
  }
  return { lists, extra, added };
}
