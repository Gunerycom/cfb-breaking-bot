# @CFBbreaking Tweet Agent

Autonomous CFB news-to-tweet pipeline for @CFBbreaking.

## How it works

Every day at 6am Central, GitHub Actions:
1. Fetches live data from 6 BossInt CFB research agents
2. Deduplicates and prioritizes stories (Tier 1/2/3)
3. Writes tweet copy (≤280 chars, casual expert voice)
4. Opens a headless browser, logs into @CFBbreaking, posts the tweets

## Setup

### 1. Push to GitHub
Create a new GitHub repo and push this project to it.

### 2. Add Secrets
Go to your repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**

Add these two secrets:
| Name | Value |
|---|---|
| `X_USERNAME` | CFBbreaking |
| `X_PASSWORD` | your X password |

### 3. Enable Actions
Go to the **Actions** tab in your repo → click **Enable GitHub Actions**

### 4. Done
The bot runs automatically every day at 6am Central. You can also trigger it manually from the Actions tab anytime.

## Local run
```bash
node run.js        # one-shot
node start.js      # daily daemon (keep terminal open)
```

## Files
- `src/ingest.js` — fetches all 6 BossInt endpoints
- `src/dedupe.js` — merges duplicate stories
- `src/prioritize.js` — Tier 1/2/3 classification
- `src/writer.js` — tweet copy composer
- `src/floodControl.js` — 15/day cap, spacing rules
- `src/poster.js` — Playwright browser automation
- `src/agent.js` — main pipeline orchestrator
- `run.js` — one-shot entry
- `start.js` — daily cron daemon
- `.github/workflows/tweet.yml` — GitHub Actions schedule
