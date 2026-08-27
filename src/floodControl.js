'use strict';

const fs = require('fs');
const path = require('path');

const STATE_DIR = path.join(__dirname, '..', 'state');
const STATE_FILE = path.join(STATE_DIR, 'daily_state.json');

const MAX_PER_DAY = parseInt(process.env.MAX_TWEETS_PER_DAY || '15', 10);
const TIER2_SPACING_MS =
  parseInt(process.env.TIER2_SPACING_MINUTES || '30', 10) * 60 * 1000;

/** Return today's date string YYYY-MM-DD in local time. */
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

/** Load or initialise today's state. */
function loadState() {
  if (!fs.existsSync(STATE_DIR)) fs.mkdirSync(STATE_DIR, { recursive: true });

  if (fs.existsSync(STATE_FILE)) {
    try {
      const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      if (raw.date === todayStr()) return raw;
    } catch (_) {}
  }

  // New day or corrupt state — reset
  return {
    date: todayStr(),
    total_today: 0,
    tier1_posted: 0,
    tier2_posted_at: [],   // array of ISO timestamps
    tier3_roundup_posted: false,
    posted_ids: [],        // source_url fingerprints to skip re-posts
  };
}

/** Persist state. */
function saveState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

/**
 * Apply flood-control rules to a list of tweet objects.
 * Returns { approved: [...], rejected: [...] } with reasons.
 */
function floodControl(tweets) {
  const state = loadState();
  const approved = [];
  const rejected = [];

  for (const tweet of tweets) {
    const reason = canPost(tweet, state);
    if (reason === true) {
      approved.push(tweet);
      // Optimistically mark as "will post"
      state.total_today++;
      if (tweet.tier === 1) state.tier1_posted++;
      if (tweet.tier === 2) state.tier2_posted_at.push(new Date().toISOString());
      if (tweet.tier === 3) state.tier3_roundup_posted = true;
      if (tweet.source_url) state.posted_ids.push(tweet.source_url);
    } else {
      rejected.push({ tweet, reason });
    }
  }

  saveState(state);

  console.log(
    `[floodControl] ${approved.length} approved, ${rejected.length} rejected. ` +
      `Daily total: ${state.total_today}/${MAX_PER_DAY}`
  );
  if (rejected.length > 0) {
    rejected.forEach((r) =>
      console.log(`  ✗ rejected (${r.reason}): "${r.tweet.text.slice(0, 60)}…"`)
    );
  }

  return { approved, rejected };
}

/**
 * Check whether a tweet passes flood-control rules.
 * Returns true if allowed, or a string reason if blocked.
 */
function canPost(tweet, state) {
  // Daily hard cap
  if (state.total_today >= MAX_PER_DAY) {
    return `daily cap reached (${MAX_PER_DAY})`;
  }

  // Skip already-posted story (by source URL fingerprint)
  if (tweet.source_url && state.posted_ids.includes(tweet.source_url)) {
    return 'already posted (same source_url)';
  }

  // Tier 2: space ≥30 min from last Tier 2 post
  if (tweet.tier === 2) {
    const lastTier2 = state.tier2_posted_at[state.tier2_posted_at.length - 1];
    if (lastTier2) {
      const diff = Date.now() - new Date(lastTier2).getTime();
      if (diff < TIER2_SPACING_MS) {
        const wait = Math.ceil((TIER2_SPACING_MS - diff) / 60000);
        return `Tier 2 spacing — wait ${wait} more min`;
      }
    }
  }

  // Tier 3: only one roundup per day
  if (tweet.tier === 3 && state.tier3_roundup_posted) {
    return 'Tier 3 roundup already posted today';
  }

  return true;
}

module.exports = { floodControl, loadState };
