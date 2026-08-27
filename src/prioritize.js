'use strict';

// ── Keyword sets for tier classification ────────────────────────────────────

const TIER1_KEYWORDS = [
  // Coaching
  'fired', 'hired as head coach', 'head coach named', 'coaching change', 'resigns as head coach',
  'interim head coach', 'named head coach', 'parts ways with head coach',
  // QB / injury
  'quarterback injured', 'qb injured', 'starting qb out', 'season-ending',
  'out for season', 'torn acl', 'concussion protocol', 'suspended for',
  // Transfer portal / recruiting
  'commits to', 'committed to', 'decommits from', 'enters transfer portal',
  'five-star commits', '5-star commits', 'no. 1 recruit commits',
  // Hard program news
  'bowl ban', 'ncaa investigation', 'ncaa sanctions', 'put on probation',
  'dismissed from team', 'arrested',
];

// Agent topics whose data is ALWAYS Tier 3 (social/fan content)
const ALWAYS_TIER3_AGENT_TOPICS = [
  'most-liked', 'most-reposted', 'fan content', 'trending college football fan',
  'meme', 'hype video', 'mascot', 'fantasy', 'survivor contest',
  'uniform reveal', 'uniform tracker',
];

const TIER2_KEYWORDS = [
  'ap top 25', 'coaches poll', 'rankings', 'ranked', 'moved up', 'moved down',
  'bowl projection', 'bowl game', 'bowl eligible', 'conference standings',
  'playoff picture', 'cfp projection', 'projected', 'prediction',
  'rivalry', 'rivalry week',
];

// Signals that indicate a fan-reaction post, not real news (force Tier 3)
const FAN_POST_SIGNALS = [
  'good morning', 'reply-style', 'rhetorical question', 'personal-milestone',
  'fan greets', 'fan pushes back', 'self-described', 'cfb sicko',
  'college football starts this', 'college football is nine days',
];

/**
 * Score an item and return tier (1, 2, or 3).
 */
function classifyItem(item) {
  const topicLower = (item.topic || '').toLowerCase();

  // Agent topics that are always Tier 3 — check FIRST before keyword scan
  for (const kw of ALWAYS_TIER3_AGENT_TOPICS) {
    if (topicLower.includes(kw)) return 3;
  }

  const text = [
    item.headline,
    item.summary,
    item.category,
  ]
    .join(' ')
    .toLowerCase();

  // Fan reaction signals → force Tier 3
  for (const signal of FAN_POST_SIGNALS) {
    if (text.includes(signal)) return 3;
  }

  // Check Tier 1 (must be concrete news, not fan opinion)
  for (const kw of TIER1_KEYWORDS) {
    if (text.includes(kw)) return 1;
  }

  // Check Tier 2
  for (const kw of TIER2_KEYWORDS) {
    if (text.includes(kw)) return 2;
  }

  // Default: Tier 3
  return 3;
}

/**
 * Prioritize all items: assign tier, sort Tier 1 first.
 */
function prioritize(items) {
  const tiered = items.map((item) => ({
    ...item,
    tier: classifyItem(item),
  }));

  tiered.sort((a, b) => a.tier - b.tier);

  const counts = { 1: 0, 2: 0, 3: 0 };
  tiered.forEach((i) => counts[i.tier]++);
  console.log(
    `[prioritize] Tier 1: ${counts[1]}, Tier 2: ${counts[2]}, Tier 3: ${counts[3]}`
  );

  return tiered;
}

module.exports = { prioritize };
