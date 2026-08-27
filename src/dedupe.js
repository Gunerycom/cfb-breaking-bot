'use strict';

/**
 * Simple token-based similarity: what fraction of words in a appear in b.
 */
function tokenSimilarity(a, b) {
  if (!a || !b) return 0;
  const normalize = (s) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

  const tokensA = new Set(normalize(a));
  const tokensB = new Set(normalize(b));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap++;
  }
  return overlap / Math.max(tokensA.size, tokensB.size);
}

/**
 * Extract team tokens from an item for overlap comparison.
 */
function teamTokens(item) {
  return (item.team || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Merge two items: keep the longer summary and combine sources.
 */
function mergeItems(a, b) {
  const merged = { ...a };
  // Keep the longer summary
  if ((b.summary || '').length > (a.summary || '').length) {
    merged.summary = b.summary;
  }
  // Keep the longer article
  if ((b.article || '').length > (a.article || '').length) {
    merged.article = b.article;
  }
  // Combine source attribution
  const sources = new Set([a.sourceUrl, b.sourceUrl].filter(Boolean));
  merged.sourceUrl = [...sources][0] || '';
  merged._allSources = [...sources];
  // Combine outlets
  const outlets = new Set([a.outlet, b.outlet].filter(Boolean));
  merged.outlet = [...outlets].join(' / ');
  // Tag as merged
  merged._mergedFrom = [a.id, b.id];
  return merged;
}

/**
 * Deduplicate: merge items that share the same team + event story.
 * Two items match if:
 *   - headline similarity > 0.5, OR
 *   - both have team overlap AND summary similarity > 0.4
 */
function dedupe(items) {
  const kept = [];

  for (const item of items) {
    let merged = false;
    for (let i = 0; i < kept.length; i++) {
      const existing = kept[i];

      const headlineSim = tokenSimilarity(item.headline, existing.headline);
      const summarySim = tokenSimilarity(item.summary, existing.summary);

      const itemTeams = teamTokens(item);
      const existTeams = teamTokens(existing);
      const teamOverlap =
        itemTeams.length > 0 &&
        existTeams.length > 0 &&
        itemTeams.some((t) => existTeams.includes(t));

      const isDuplicate =
        headlineSim > 0.5 || (teamOverlap && summarySim > 0.4);

      if (isDuplicate) {
        kept[i] = mergeItems(existing, item);
        merged = true;
        break;
      }
    }
    if (!merged) kept.push(item);
  }

  console.log(`[dedupe] ${items.length} → ${kept.length} items after dedup`);
  return kept;
}

module.exports = { dedupe };
