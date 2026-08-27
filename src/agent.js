'use strict';

require('dotenv').config();
const fs = require('fs');
const path = require('path');

const { ingest } = require('./ingest');
const { dedupe } = require('./dedupe');
const { prioritize } = require('./prioritize');
const { write } = require('./writer');
const { floodControl } = require('./floodControl');
const { postAll, DRY_RUN } = require('./poster');

const LOG_DIR = path.join(__dirname, '..', 'logs');

function getLogPath() {
  if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return path.join(LOG_DIR, `run-${ts}.json`);
}

/**
 * Main pipeline: ingest → dedupe → prioritize → write → flood-control → post
 */
async function runPipeline() {
  const runStart = new Date().toISOString();
  console.log(`\n══════════════════════════════════════════════`);
  console.log(`[@CFBbreaking] Run started at ${runStart}`);
  console.log(`  DRY_RUN: ${DRY_RUN}`);
  console.log(`══════════════════════════════════════════════`);

  const log = { runStart, dryRun: DRY_RUN };

  try {
    // Step 1 — Ingest
    const raw = await ingest();
    log.ingestCount = raw.length;

    if (raw.length === 0) {
      console.log('[agent] No items within lookback window. Nothing to post.');
      log.outcome = 'no_items';
      writeLog(log);
      return log;
    }

    // Step 2 — Dedupe
    const deduped = dedupe(raw);
    log.dedupedCount = deduped.length;

    // Step 3 — Prioritize
    const tiered = prioritize(deduped);
    log.tiered = {
      tier1: tiered.filter((i) => i.tier === 1).length,
      tier2: tiered.filter((i) => i.tier === 2).length,
      tier3: tiered.filter((i) => i.tier === 3).length,
    };

    // Step 4 — Write
    const tweets = write(tiered);
    log.tweetsComposed = tweets.length;
    log.tweets = tweets;

    if (tweets.length === 0) {
      console.log('[agent] No tweets composed (nothing qualifies). Skipping post.');
      log.outcome = 'nothing_qualifies';
      writeLog(log);
      return log;
    }

    // Step 5 — Flood control
    const { approved, rejected } = floodControl(tweets);
    log.approved = approved.length;
    log.rejected = rejected.length;

    if (approved.length === 0) {
      console.log('[agent] All tweets blocked by flood control. Nothing posted.');
      log.outcome = 'flood_control_blocked';
      writeLog(log);
      return log;
    }

    // Step 6 — Post
    const postResults = await postAll(approved);
    log.postResults = postResults.map((r) => ({
      text: r.tweet.text.slice(0, 80),
      tier: r.tweet.tier,
      success: r.result.success,
      ids: r.result.ids,
      error: r.result.error,
    }));
    log.outcome = 'posted';

    console.log(`\n[agent] ✅ Done. ${approved.length} tweet(s) posted.`);
  } catch (err) {
    console.error(`[agent] ❌ Pipeline error: ${err.message}`);
    log.outcome = 'error';
    log.error = err.message;
  }

  log.runEnd = new Date().toISOString();
  writeLog(log);
  return log;
}

function writeLog(log) {
  try {
    const logPath = getLogPath();
    fs.writeFileSync(logPath, JSON.stringify(log, null, 2), 'utf8');
    console.log(`[agent] Log saved → ${logPath}`);
  } catch (e) {
    console.warn('[agent] Could not write log:', e.message);
  }
}

module.exports = { runPipeline };
