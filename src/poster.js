'use strict';

require('dotenv').config();
const { TwitterApi } = require('twitter-api-v2');

const DRY_RUN = process.env.DRY_RUN === 'true';

// ── Twitter API Client (OAuth 1.0a User Context) ───────────────────────────
let client;

function getClient() {
  if (!client) {
    const appKey = process.env.TWITTER_API_KEY;
    const appSecret = process.env.TWITTER_API_SECRET;
    const accessToken = process.env.TWITTER_ACCESS_TOKEN;
    const accessSecret = process.env.TWITTER_ACCESS_SECRET;

    if (!appKey || !appSecret || !accessToken || !accessSecret) {
      throw new Error(
        'Missing Twitter API credentials (TWITTER_API_KEY, TWITTER_API_SECRET, TWITTER_ACCESS_TOKEN, TWITTER_ACCESS_SECRET)'
      );
    }

    client = new TwitterApi({
      appKey,
      appSecret,
      accessToken,
      accessSecret,
    });
  }
  return client.readWrite;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── Tweet posting helpers ──────────────────────────────────────────────────

/**
 * Post a single standalone tweet via official Twitter API v2.
 */
async function postSingle(text) {
  if (DRY_RUN) {
    console.log(`[poster][DRY] Would post: "${text}"`);
    return { id: 'dry-' + Date.now(), text };
  }

  const rwClient = getClient();
  const res = await rwClient.v2.tweet(text);
  console.log(`[poster] ✅ Posted tweet (ID: ${res.data.id}): "${text.slice(0, 60)}…"`);
  return res.data;
}

/**
 * Post a tweet thread: first tweet, then chained replies.
 */
async function postThread(firstText, threadTexts) {
  const first = await postSingle(firstText);
  const ids = [first.id];
  let replyToId = first.id;

  for (const text of threadTexts) {
    if (DRY_RUN) {
      console.log(`[poster][DRY] Would reply to ${replyToId}: "${text}"`);
      replyToId = 'dry-' + Date.now();
      ids.push(replyToId);
    } else {
      await sleep(2000);
      const rwClient = getClient();
      const res = await rwClient.v2.reply(text, replyToId);
      replyToId = res.data.id;
      ids.push(replyToId);
      console.log(`[poster] ✅ Posted reply (ID: ${replyToId}): "${text.slice(0, 60)}…"`);
    }
  }

  return ids;
}

/**
 * Post all approved tweets in sequence.
 */
async function postAll(approvedTweets) {
  const results = [];

  for (let i = 0; i < approvedTweets.length; i++) {
    const tweet = approvedTweets[i];
    try {
      let ids;
      if (tweet.thread && Array.isArray(tweet.thread) && tweet.thread.length > 0) {
        ids = await postThread(tweet.text, tweet.thread);
      } else {
        const posted = await postSingle(tweet.text);
        ids = [posted.id];
      }

      results.push({ tweet, result: { success: true, ids } });

      // Small spacing between separate tweets
      if (i < approvedTweets.length - 1) {
        await sleep(3000);
      }
    } catch (err) {
      const detail = err.data ? JSON.stringify(err.data) : err.message;
      const status = err.code || err.status || '';
      console.error(`[poster] ❌ Failed to post (HTTP ${status}): ${detail}`);
      results.push({ tweet, result: { success: false, error: detail } });
    }
  }

  return results;
}

module.exports = { postAll, postSingle, postThread, DRY_RUN };
