'use strict';

require('dotenv').config();
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const DRY_RUN = process.env.DRY_RUN === 'true';
const COOKIES_PATH = path.join(__dirname, '..', 'state', 'x_cookies.json');
const SCREENSHOT_DIR = path.join(__dirname, '..', 'logs');

// ── Browser session ──────────────────────────────────────────────────────────

async function launchBrowser() {
  return await chromium.launch({
    headless: false, // Headed mode — uses xvfb on CI to avoid bot detection
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-blink-features=AutomationControlled',
      '--disable-infobars',
      '--window-size=1280,900',
    ],
  });
}

/**
 * Save a debug screenshot on failure.
 */
async function debugScreenshot(page, label) {
  try {
    if (!fs.existsSync(SCREENSHOT_DIR)) fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    const file = path.join(SCREENSHOT_DIR, `debug-${label}-${Date.now()}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log(`[poster] Debug screenshot saved → ${file}`);
  } catch (_) {}
}

/**
 * Log into X.com and save cookies for reuse.
 */
async function login(page) {
  const username = process.env.X_USERNAME;
  const password = process.env.X_PASSWORD;

  if (!username || !password) {
    throw new Error('X_USERNAME and X_PASSWORD must be set in .env');
  }

  console.log('[poster] Logging into X.com…');

  // Remove webdriver flag to avoid detection
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
  });

  await page.goto('https://x.com/i/flow/login', { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(5000);

  // Username step — target input inside modal dialog or with placeholder
  console.log('[poster] Waiting for username field…');
  const usernameInput = page
    .locator(
      '[role="dialog"] input[name="text"], [role="dialog"] input, input[placeholder*="username" i], input[placeholder*="email" i], input[autocomplete="username"], input[name="text"]'
    )
    .first();
  try {
    await usernameInput.waitFor({ state: 'visible', timeout: 30000 });
  } catch (e) {
    await debugScreenshot(page, 'username-not-found');
    throw new Error('Username field not found — see debug screenshot. ' + e.message);
  }

  await usernameInput.click();
  await page.waitForTimeout(500);
  await usernameInput.fill(username);
  await page.waitForTimeout(1000);

  // Click Next/Continue button or press Enter
  const nextBtn = page
    .locator('[role="dialog"] button:has-text("Next"), [role="dialog"] button:has-text("Continue"), button:has-text("Next"), button:has-text("Continue")')
    .first();
  if (await nextBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await nextBtn.click();
  } else {
    await page.keyboard.press('Enter');
  }
  await page.waitForTimeout(3000);

  // Handle "enter phone/username" verification prompt if it appears
  const extraInput = page
    .locator('[role="dialog"] input[data-testid="ocfEnterTextTextInput"], [role="dialog"] input[name="text"], input[data-testid="ocfEnterTextTextInput"]')
    .first();
  if (await extraInput.isVisible({ timeout: 4000 }).catch(() => false)) {
    console.log('[poster] Extra verification step detected, filling…');
    await extraInput.fill(username);
    const extraBtn = page.locator('[role="dialog"] button:has-text("Next"), button:has-text("Next")').first();
    if (await extraBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await extraBtn.click();
    } else {
      await page.keyboard.press('Enter');
    }
    await page.waitForTimeout(3000);
  }

  // Password step
  console.log('[poster] Waiting for password field…');
  const passwordInput = page
    .locator('[role="dialog"] input[type="password"], [role="dialog"] input[name="password"], input[name="password"], input[type="password"]')
    .first();
  try {
    await passwordInput.waitFor({ state: 'visible', timeout: 30000 });
  } catch (e) {
    await debugScreenshot(page, 'password-not-found');
    throw new Error('Password field not found — see debug screenshot. ' + e.message);
  }

  await passwordInput.click();
  await page.waitForTimeout(500);
  await passwordInput.fill(password);
  await page.waitForTimeout(1000);

  // Click Log in button or press Enter
  const loginBtn = page
    .locator('[role="dialog"] button:has-text("Log in"), [role="dialog"] button[data-testid="LoginForm_Login_Button"], button:has-text("Log in")')
    .first();
  if (await loginBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await loginBtn.click();
  } else {
    await page.keyboard.press('Enter');
  }

  // Wait for redirect to home
  try {
    await page.waitForURL('**/home', { timeout: 30000 });
  } catch (e) {
    await debugScreenshot(page, 'login-redirect-failed');
    throw new Error('Login redirect to /home failed — see debug screenshot. ' + e.message);
  }
  await page.waitForTimeout(3000);

  console.log('[poster] Logged in successfully.');

  // Save cookies for next run
  const cookies = await page.context().cookies();
  const dir = path.dirname(COOKIES_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(COOKIES_PATH, JSON.stringify(cookies, null, 2));
  console.log('[poster] Session cookies saved.');
}

/**
 * Load saved cookies into the browser context.
 */
async function loadSession(context) {
  if (!fs.existsSync(COOKIES_PATH)) return false;
  try {
    const cookies = JSON.parse(fs.readFileSync(COOKIES_PATH, 'utf8'));
    await context.addCookies(cookies);
    console.log('[poster] Loaded saved session cookies.');
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Post a single tweet via the X.com UI.
 */
async function postSingle(text, browser, context) {
  if (DRY_RUN) {
    console.log(`[poster][DRY] Would post: "${text}"`);
    return { id: 'dry-' + Date.now() };
  }

  const page = await context.newPage();
  try {
    // Retry navigation up to 3 times
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await page.goto('https://x.com/compose/post', { waitUntil: 'domcontentloaded', timeout: 60000 });
        break;
      } catch (e) {
        if (attempt === 3) throw e;
        console.log(`[poster] Navigation attempt ${attempt} failed, retrying…`);
        await page.waitForTimeout(5000);
      }
    }
    await page.waitForTimeout(3000);

    // Check if we're redirected to login (session expired)
    if (page.url().includes('/login') || page.url().includes('/i/flow/login')) {
      console.log('[poster] Session expired, re-logging in…');
      await login(page);
      await page.goto('https://x.com/compose/post', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForTimeout(3000);
    }

    // Click the tweet compose box
    const composeBox = page.locator('[data-testid="tweetTextarea_0"]');
    try {
      await composeBox.waitFor({ timeout: 20000 });
    } catch (e) {
      await debugScreenshot(page, 'compose-not-found');
      throw new Error('Compose box not found — see debug screenshot. ' + e.message);
    }
    await composeBox.click();
    await page.waitForTimeout(500);

    // Type the tweet text
    await composeBox.fill(text);
    await page.waitForTimeout(1000);

    // Click the Post button
    const postBtn = page.locator('[data-testid="tweetButton"], [data-testid="tweetButtonInline"]').first();
    try {
      await postBtn.waitFor({ timeout: 10000 });
    } catch (e) {
      await debugScreenshot(page, 'post-button-not-found');
      throw new Error('Post button not found — see debug screenshot. ' + e.message);
    }
    await postBtn.click();
    await page.waitForTimeout(4000);

    console.log(`[poster] Tweet posted: "${text.slice(0, 60)}…"`);
    return { id: 'posted-' + Date.now() };
  } finally {
    await page.close();
  }
}

/**
 * Post a thread: first tweet then replies.
 */
async function postThread(firstText, threadTexts, browser, context) {
  const first = await postSingle(firstText, browser, context);
  const ids = [first.id];

  for (const text of threadTexts) {
    await sleep(3000);
    const reply = await postSingle(text, browser, context);
    ids.push(reply.id);
  }

  return ids;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Post all approved tweets using a single browser session.
 */
async function postAll(approvedTweets) {
  if (DRY_RUN) {
    const results = [];
    for (const tweet of approvedTweets) {
      console.log(`[poster][DRY] Would post (Tier ${tweet.tier}): "${tweet.text}"`);
      if (tweet.thread && Array.isArray(tweet.thread)) {
        tweet.thread.forEach((t) => console.log(`[poster][DRY]  ↳ thread: "${t}"`));
      }
      results.push({ tweet, result: { success: true, ids: ['dry-' + Date.now()] } });
    }
    return results;
  }

  const browser = await launchBrowser();
  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    viewport: { width: 1280, height: 900 },
    extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' },
    locale: 'en-US',
    timezoneId: 'America/New_York',
  });

  // Try to restore saved session; if not, log in fresh
  const hasSession = await loadSession(context);
  if (!hasSession) {
    const page = await context.newPage();
    await login(page);
    await page.close();
  }

  const results = [];
  for (const tweet of approvedTweets) {
    try {
      let ids;
      if (tweet.thread && Array.isArray(tweet.thread) && tweet.thread.length > 0) {
        ids = await postThread(tweet.text, tweet.thread, browser, context);
      } else {
        const posted = await postSingle(tweet.text, browser, context);
        ids = [posted.id];
      }
      results.push({ tweet, result: { success: true, ids } });
      if (approvedTweets.indexOf(tweet) < approvedTweets.length - 1) {
        await sleep(5000);
      }
    } catch (err) {
      console.error(`[poster] Failed: ${err.message}`);
      results.push({ tweet, result: { success: false, error: err.message } });
    }
  }

  await browser.close();
  return results;
}

module.exports = { postAll, DRY_RUN };
