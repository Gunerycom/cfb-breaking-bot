'use strict';

const MAX_CHARS = 280;

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Hard-truncate text to maxLen chars, breaking at a word boundary. */
function truncate(text, maxLen = MAX_CHARS) {
  if (text.length <= maxLen) return text;
  const cut = text.lastIndexOf(' ', maxLen - 3);
  return text.slice(0, cut > 0 ? cut : maxLen - 3) + '…';
}

/** Format attribution: "(ESPN)" or "(per ESPN)" for projections. */
function attribution(item, isProjection = false) {
  const outlet = (item.outlet || '').split(' / ')[0].trim();
  if (!outlet) return '';
  return isProjection ? ` (per ${outlet})` : ` (${outlet})`;
}

/** Extract the sharpest lead sentence from a summary. */
function leadSentence(text) {
  if (!text) return '';
  // First sentence, capped at ~120 chars
  const first = text.split(/[.\n]/)[0].trim();
  return first.length > 120 ? first.slice(0, 117) + '…' : first;
}

// ── Tweet composers per tier ─────────────────────────────────────────────────

/**
 * Strip markdown headers and bullets for clean tweet text.
 */
function stripMarkdown(text) {
  return text
    .replace(/^#{1,6}\s+/gm, '')  // headings
    .replace(/\*\*/g, '')           // bold
    .replace(/\*/g, '')             // italic
    .replace(/^[-*•]\s+/gm, '')    // bullets
    .replace(/\n{2,}/g, ' ')        // multi-newlines
    .trim();
}

/**
 * Tier 1 — breaking news. Starts with 🚨.
 * Returns { text, thread? }
 */
function composeTier1(item) {
  const attr = attribution(item);
  const lead = leadSentence(item.summary || item.headline);
  let text = `🚨 ${lead}${attr}`;
  text = truncate(text);

  const thread = [];

  // Second tweet: clean article detail (strip markdown)
  if (item.article && item.article.length > 200) {
    const cleanArticle = stripMarkdown(item.article);
    const detail = leadSentence(
      cleanArticle.replace(stripMarkdown(item.summary || ''), '').trim()
    );
    if (detail && detail.length > 20 && detail !== lead) {
      thread.push(truncate(detail));
    }
  }

  // Final tweet in thread: source link
  if (item.sourceUrl) {
    thread.push(item.sourceUrl);
  }

  return { text, thread: thread.length > 0 ? thread : false };
}

/**
 * Tier 2 — rankings / projections. No emoji.
 * Returns { text, thread? }
 */
function composeTier2(item) {
  const combinedText = (item.headline + ' ' + item.summary).toLowerCase();
  const isProjection =
    combinedText.includes('project') ||
    combinedText.includes('predict') ||
    combinedText.includes('per ') ||
    combinedText.includes('expected to');

  const attr = attribution(item, isProjection);

  // Prefer the headline as the lead if it's concise and informative
  const hl = (item.headline || '').trim();
  const sm = leadSentence(item.summary || '');
  const lead = hl.length > 0 && hl.length <= 160 ? hl : sm;

  let text = `${lead}${attr}`;
  text = truncate(text);

  const thread = item.sourceUrl ? [item.sourceUrl] : false;
  return { text, thread };
}

/**
 * Tier 3 — batch roundup. Returns a single "Also today:" tweet.
 * items: array of Tier 3 items
 */
function composeTier3Roundup(items) {
  if (items.length === 0) return null;

  const bullets = items
    .slice(0, 5) // cap at 5 bullet points
    .map((item) => {
      const hl = item.headline || item.summary || '';
      const short = hl.length > 80 ? hl.slice(0, 77) + '…' : hl;
      return `• ${short}`;
    });

  let text = 'Also today:\n' + bullets.join('\n');
  text = truncate(text, MAX_CHARS);

  return { text, thread: false };
}

// ── Main writer ──────────────────────────────────────────────────────────────

/**
 * Convert prioritized items into tweet-ready objects.
 * @param {Array} items - tiered items from prioritize()
 * @returns {Array} tweet objects with { tier, text, source_url, post_at, thread }
 */
function write(items) {
  const now = new Date().toISOString();
  const tweets = [];

  const tier1Items = items.filter((i) => i.tier === 1);
  const tier2Items = items.filter((i) => i.tier === 2);
  const tier3Items = items.filter((i) => i.tier === 3);

  // ── Tier 1: immediate, one per story ──────────────────────────────────────
  for (const item of tier1Items) {
    const { text, thread } = composeTier1(item);
    tweets.push({
      tier: 1,
      text,
      source_url: item.sourceUrl || '',
      post_at: 'immediate',
      thread,
    });
  }

  // ── Tier 2: scheduled, spaced out ─────────────────────────────────────────
  const spacingMs = parseInt(process.env.TIER2_SPACING_MINUTES || '30', 10) * 60 * 1000;
  let nextTier2 = Date.now() + 5 * 60 * 1000; // first Tier 2: 5 min from now

  for (const item of tier2Items.slice(0, 4)) { // max 4 per run
    const { text, thread } = composeTier2(item);
    tweets.push({
      tier: 2,
      text,
      source_url: item.sourceUrl || '',
      post_at: new Date(nextTier2).toISOString(),
      thread,
    });
    nextTier2 += spacingMs;
  }

  // ── Tier 3: one roundup tweet ──────────────────────────────────────────────
  const roundup = composeTier3Roundup(tier3Items);
  if (roundup) {
    tweets.push({
      tier: 3,
      text: roundup.text,
      source_url: '',
      post_at: new Date(nextTier2).toISOString(),
      thread: false,
    });
  }

  console.log(`[writer] Composed ${tweets.length} tweet(s) (T1: ${tier1Items.length}, T2: ${Math.min(tier2Items.length, 4)}, T3: ${tier3Items.length > 0 ? 1 : 0} roundup)`);
  return tweets;
}

module.exports = { write };
