'use strict';
require('dotenv').config();
const axios = require('axios');

// ── Unique agent endpoints (deduplicated) ───────────────────────────────────
const ENDPOINTS = [
  'https://lab.bossint.ai/api/agents/7743f55d-9214-46e7-8d76-349f0d02cfcb/latest',
  'https://lab.bossint.ai/api/agents/f9a81f63-95e0-4512-8ec4-5746b0ae09ca/latest',
  'https://lab.bossint.ai/api/agents/911e6ab1-cc8f-4f34-9d86-45bf089fb5a1/latest',
  'https://lab.bossint.ai/api/agents/2ebb647a-a781-429b-add3-917473c68345/latest',
  'https://lab.bossint.ai/api/agents/4560210e-06da-4f92-a2ed-ee7600cf7543/latest',
  'https://lab.bossint.ai/api/agents/92ff113e-cf0b-45b3-829b-d86be7113331/latest',
];

const LOOKBACK_HOURS = parseInt(process.env.LOOKBACK_HOURS || '24', 10);

/**
 * Fetch a single agent endpoint and return normalised items.
 */
async function fetchAgent(url) {
  const res = await axios.get(url, { timeout: 15000 });
  const body = res.data;

  const agentId = body.agent_id || url;
  const topic = body.data?.prompt || '';
  const generatedAt = body.data?.generated_at || body.last_run_at || null;
  const rawItems = body.data?.data || [];

  return rawItems.map((item, idx) => ({
    id: `${agentId}::${idx}`,
    agentId,
    topic,
    generatedAt,
    // Normalise common field names across all agents
    headline: item.headline || item.title || item.post_title || '',
    summary: item.summary || item.description || item.post_summary || item.news_detail || '',
    article: item.article || '',
    team: item.team || item.team_or_program || item.teams_involved || item.teams_mentioned || '',
    category: item.category || item.content_type || '',
    publishedDate: item.published_date || item.post_date || item.timestamp || generatedAt || '',
    sourceUrl: item.source_url || '',
    outlet: item.outlet || item.channel || '',
    // Preserve raw fields for writer fallback
    _raw: item,
  }));
}

/**
 * Filter items to the last LOOKBACK_HOURS window.
 */
function withinLookback(item) {
  const cutoff = Date.now() - LOOKBACK_HOURS * 60 * 60 * 1000;
  const ts = item.publishedDate
    ? new Date(item.publishedDate).getTime()
    : item.generatedAt
    ? new Date(item.generatedAt).getTime()
    : null;

  // If we can't parse a date, keep the item (agent just ran, data is fresh)
  if (!ts || isNaN(ts)) return true;
  return ts >= cutoff;
}

/**
 * Main ingest: fetch all agents in parallel, flatten, filter to lookback window.
 */
async function ingest() {
  const results = await Promise.allSettled(ENDPOINTS.map(fetchAgent));

  const pool = [];
  for (const [i, result] of results.entries()) {
    if (result.status === 'fulfilled') {
      pool.push(...result.value);
    } else {
      console.warn(`[ingest] Agent ${i + 1} failed: ${result.reason?.message}`);
    }
  }

  const filtered = pool.filter(withinLookback);
  console.log(`[ingest] ${pool.length} total items, ${filtered.length} within last ${LOOKBACK_HOURS}h`);
  return filtered;
}

module.exports = { ingest };
