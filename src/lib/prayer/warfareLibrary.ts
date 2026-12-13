/** Original devotional prayers and reference-only study collections.
 * Third-party devotional text is intentionally not bundled in this public repository.
 */
export type WarfareTopic = "protection" | "calling" | "peace" | "provision";
export type WarfarePrayer = {
  id: string;
  title: string;
  topic: WarfareTopic;
  prayer: string;
  refs: string[];
};

export const WARFARE_TOPICS: { id: WarfareTopic; label: string }[] = [
  { id: "protection", label: "Protection & family" },
  { id: "calling", label: "Calling & authority" },
  { id: "peace", label: "Peace & discernment" },
  { id: "provision", label: "Provision & relationships" },
];

export const WARFARE_PRAYERS: WarfarePrayer[] = [
  { id: "warfare-01", title: "Standing in Christ", topic: "protection", refs: ["Ephesians 6:10-18", "Psalm 34:7"], prayer: "Father, in Jesus' name, strengthen me in Your might. Clothe me with truth, righteousness, faith and peace. Send Your angels as You will to guard my household, and teach me to stand firm in love and obedience. Amen." },
  { id: "warfare-02", title: "Protection day and night", topic: "protection", refs: ["Psalm 91:9-12", "Psalm 121:7-8"], prayer: "Lord Jesus, I place my coming and going in Your hands. Father, give Your angels charge over us according to Your will. Guide our decisions, keep us attentive and wise, and let our home be a place of peace. Amen." },
  { id: "warfare-03", title: "Freedom from evil and fear", topic: "calling", refs: ["James 4:7-8", "Colossians 2:13-15"], prayer: "In Jesus' name, I submit myself to God and resist the devil. I renounce bitterness, deception and fear. Lord, expose whatever needs correction in me, deliver me from evil, and establish my calling in truth. Amen." },
  { id: "warfare-04", title: "Covering my family", topic: "protection", refs: ["Psalm 91:1-4", "Isaiah 54:17"], prayer: "Father, I entrust my family to You. Protect our bodies, hearts and relationships. Let Your angels serve Your purposes for us, and give us the wisdom to recognize danger, seek help when needed and respond in love. Amen." },
  { id: "warfare-05", title: "Freedom from condemnation", topic: "calling", refs: ["Romans 8:1", "Romans 8:33-39"], prayer: "Jesus, my hope rests in Your finished work. I reject condemnation and receive Your mercy. Give me courage to acknowledge and repair real mistakes, forgive others and walk confidently in the identity You have given me. Amen." },
  { id: "warfare-06", title: "Life, safety and courage", topic: "protection", refs: ["Psalm 27:1", "Psalm 121:1-8"], prayer: "Father, You are my refuge and strength. Protect us from harm and guide our choices toward life and wisdom. Give me courage in uncertainty and gratitude for every day You entrust to me. In Jesus' name, Amen." },
  { id: "warfare-07", title: "Doors and direction", topic: "calling", refs: ["Proverbs 3:5-6", "Colossians 4:3-4"], prayer: "Lord, open the doors that serve Your purposes and close those that would lead me astray. Remove obstacles where You will, direct my steps and teach me to act with patience, integrity and courage. Amen." },
  { id: "warfare-08", title: "Timing and perseverance", topic: "calling", refs: ["Galatians 6:9", "Psalm 27:14"], prayer: "Father, strengthen me when progress is slow. Give me clarity about what to change, what to continue and when to wait. Help me recognize timely opportunities without mistaking urgency for Your direction. Amen." },
  { id: "warfare-09", title: "My life in God's hands", topic: "calling", refs: ["Psalm 139:13-18", "Ephesians 2:10"], prayer: "Lord Jesus, my future belongs to You. Renew my mind, order my steps and help me walk in the good works You have prepared. I surrender my plans to You and choose faithfulness today. Amen." },
  { id: "warfare-10", title: "Peace over my home", topic: "protection", refs: ["Psalm 127:1", "John 14:27"], prayer: "Father, let Your peace fill our home. Protect our relationships, help us forgive one another, and give us wisdom to care for our property and responsibilities. Let this household reflect Your love. Amen." },
  { id: "warfare-11", title: "A legacy of freedom", topic: "calling", refs: ["2 Corinthians 5:17", "Galatians 5:1"], prayer: "Jesus, thank You for the new life found in You. Help me break patterns of anger, fear, dishonesty and unwise choices. Teach me to model repentance, kindness and courage for those who follow me. Amen." },
  { id: "warfare-12", title: "Truth and discernment", topic: "calling", refs: ["Psalm 25:4-5", "James 1:5"], prayer: "Father, bring truth to light and give me sound judgment. Guard me against deception, including my own assumptions. Help me examine evidence, seek wise counsel, and respond justly and peacefully. Amen." },
  { id: "warfare-13", title: "Peace of mind", topic: "peace", refs: ["Philippians 4:6-9", "2 Timothy 1:7"], prayer: "Holy Spirit, quiet my anxious thoughts and renew my mind with truth. Give me love, courage and self-control. Help me receive rest and support when I need it, and guard my heart with Christ's peace. Amen." },
  { id: "warfare-14", title: "Relationships and wise counsel", topic: "provision", refs: ["Proverbs 15:22", "Colossians 4:5-6"], prayer: "Lord, bring trustworthy relationships into my life and help me become a trustworthy person in return. Give me discernment in partnerships and humility to listen. Let my conversations serve others and honor You. Amen." },
  { id: "warfare-15", title: "Financial provision and stewardship", topic: "provision", refs: ["Matthew 6:31-34", "Philippians 4:19", "James 1:5"], prayer: "Father, You know my needs. Provide daily bread, wisdom and honest opportunities. Help me protect my household, honor legitimate obligations and steward what I receive. I refuse to let fear or greed govern my decisions. Establish the work of my hands. Amen." },
  { id: "warfare-16", title: "Rest and peaceful sleep", topic: "peace", refs: ["Psalm 4:8", "Psalm 121:3-4"], prayer: "Lord, I surrender this night to You. Let me rest in Your care. Give me peace, clarity and restorative sleep, and help me approach dreams and impressions with wisdom rather than fear. Amen." },
  { id: "warfare-17", title: "Grace and assurance in Christ", topic: "calling", refs: ["Hebrews 4:14-16", "Romans 8:34"], prayer: "Jesus, thank You that You intercede for us. I come before the throne of grace with confidence in Your mercy. Help me walk in forgiveness, repair what I can and rest in Your love. Amen." },
  { id: "warfare-18", title: "Ministry and service", topic: "calling", refs: ["Matthew 28:18-20", "Ephesians 6:18-20"], prayer: "Father, strengthen the work You have entrusted to me. Grant boldness to speak truth with gentleness, perseverance through adversity and humility to serve. Let every assignment honor Jesus and bless people. Amen." },
  { id: "warfare-19", title: "Children and future generations", topic: "protection", refs: ["Deuteronomy 6:6-7", "Psalm 127:3-5"], prayer: "Lord, I place my children and future generations before You. Guide their growth, relationships and decisions. Help me create a safe and loving home, teach them Your Word and model a faithful life. Amen." },
  { id: "warfare-20", title: "Health and strength", topic: "protection", refs: ["James 5:13-16", "1 Corinthians 6:19-20"], prayer: "Father, I ask for healing, strength and endurance in Jesus' name. Give wisdom to those who care for us, help me care for my body, and sustain me in whatever I face. Let Your grace be sufficient for each day. Amen." },
];

export type ScriptureCollection = { title: string; refs: string[]; note?: string };

export const FINANCIAL_SCRIPTURE_COLLECTIONS: ScriptureCollection[] = [
  { title: "God's Provision & Abundance", refs: ["Genesis 22:14", "Deuteronomy 8:18", "Psalm 23:1", "Psalm 37:25"] },
  { title: "Giving & Generosity", refs: ["Malachi 3:10", "Proverbs 11:24-25", "Luke 6:38", "2 Corinthians 9:7"] },
  { title: "Work Ethic & Diligence", refs: ["Proverbs 12:11", "Proverbs 22:29", "Colossians 3:23", "Ecclesiastes 9:10"] },
  { title: "Wisdom, Planning & Stewardship", refs: ["Proverbs 21:5", "Proverbs 21:20", "Luke 14:28", "1 Corinthians 4:2"] },
  { title: "Debt & Greed Warnings", refs: ["Proverbs 22:7", "Ecclesiastes 5:10", "Matthew 6:24"] },
  { title: "Contentment & Trust", refs: ["1 Timothy 6:6", "Hebrews 13:5", "Philippians 4:19"] },
];

// Original study notes inspired by the chapter themes of Curry R. Blake's 2014 manual;
// not a reproduction of the manual or a claim that its interpretations are Scripture.
export const KINGDOM_FINANCE_STUDY: (ScriptureCollection & { page: number })[] = [
  { title: "Introduction to Kingdom Finance", page: 4, refs: ["Matthew 6:24", "Galatians 2:20", "Ephesians 4:28"], note: "Consider money as a resource for serving God and people. What motivates the way you earn, spend and give?" },
  { title: "Tithing", page: 11, refs: ["Genesis 14:18-24", "Malachi 3:8-12", "Matthew 23:23"], note: "Compare Abraham's gift, Israel's covenant obligations and Jesus' emphasis on justice, mercy and faith. Christians differ on how tithing applies under the new covenant." },
  { title: "Offerings", page: 25, refs: ["Mark 12:28-34", "Hebrews 10:16-18", "2 Corinthians 9:7"], note: "Explore worship, the motives of giving and Christ's completed sacrifice. Give freely rather than to secure a guaranteed result." },
  { title: "Sowing and Reaping", page: 28, refs: ["Genesis 8:22", "Matthew 6:24-34", "2 Corinthians 9:6-11", "Galatians 6:7-10"], note: "Study the distinction between ordinary sowing and God's fatherly care. The manual describes sowing and reaping as an earthly principle, a distinction from some Kingdom-finance teachers." },
  { title: "Power to Get Wealth and Establish God's Covenant", page: 38, refs: ["Deuteronomy 8:18", "James 1:27", "Ephesians 1:3"], note: "Read Deuteronomy in its covenant context; reflect on how resources can help vulnerable people and serve God's purposes." },
  { title: "Kingdom Stewards", page: 40, refs: ["1 Corinthians 4:1-2", "1 Peter 4:10-11", "Luke 16:10-13"], note: "Practice accountability, careful administration and faithful use of what has been entrusted to you." },
  { title: "Faith and Finances", page: 49, refs: ["Matthew 6:11", "Philippians 4:6-7", "James 1:5"], note: "The manual discusses George Müller and Lester Sumrall as examples of trust in provision. Record your requests, actions and actual outcomes without treating testimony as a guaranteed pattern." },
  { title: "Kingdom / Ministry Finances", page: 52, refs: ["Philippians 4:19", "James 2:15-17", "Matthew 6:33"], note: "Consider whether your use of resources meets genuine needs and serves others. Protect essential obligations, and give without coercion or expectation of a specific payout." },
];

const TOPICS = new Set(WARFARE_TOPICS.map((topic) => topic.id));
const MAX_PRAYERS = 200;
export const MAX_PRAYER_IMPORT_BYTES = 256 * 1024;

/** Validate local-only imports; ignore arbitrary fields and never render input as markup. */
export function parsePrivatePrayerPack(raw: string): WarfarePrayer[] {
  if (new TextEncoder().encode(raw).length > MAX_PRAYER_IMPORT_BYTES) throw new Error("Prayer pack is too large.");
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== "object" || !("version" in data) || data.version !== 1 || !("prayers" in data) || !Array.isArray(data.prayers) || !data.prayers.length || data.prayers.length > MAX_PRAYERS) {
    throw new Error("Choose a version 1 prayer pack containing 1–200 prayers.");
  }
  const ids = new Set<string>();
  return data.prayers.map((value: unknown) => {
    if (!value || typeof value !== "object") throw new Error("Invalid prayer entry.");
    const item = value as Record<string, unknown>;
    if (typeof item.id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(item.id) || ids.has(item.id) || typeof item.title !== "string" || !item.title.trim() || item.title.length > 160 || typeof item.topic !== "string" || !TOPICS.has(item.topic as WarfareTopic) || typeof item.prayer !== "string" || !item.prayer.trim() || item.prayer.length > 12000 || !Array.isArray(item.refs) || item.refs.length > 12 || item.refs.some((ref) => typeof ref !== "string" || !ref.trim() || ref.length > 80)) {
      throw new Error("Invalid or duplicate prayer entry.");
    }
    ids.add(item.id);
    return { id: item.id, title: item.title.trim(), topic: item.topic as WarfareTopic, prayer: item.prayer.trim(), refs: [...item.refs] as string[] };
  });
}
