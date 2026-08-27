# @CFBbreaking Tweet Agent (Official Twitter API v2)

Autonomous CFB news-to-tweet pipeline for `@CFBbreaking` using the official Twitter API v2 (`twitter-api-v2`).

## Features
- Ingests real-time dynamic data from 6 BossInt research agents
- Automatic deduplication and Tier 1 / 2 / 3 prioritization
- Casual expert breaking-news formatting (≤280 chars)
- Post flood control (max 15 tweets/day, spaced Tier 2 posts, Tier 3 daily roundup)
- Posts directly via Twitter API v2 OAuth 1.0a User Context

## GitHub Actions Secrets Setup

Go to your repository → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**:

| Secret Name | Value |
|---|---|
| `TWITTER_API_KEY` | `4Lcb1SgqZvYaSidwZbbRbCcUQ` |
| `TWITTER_API_SECRET` | `zxwpTUsoSYrGX64HwilUDZ2rK3A4Lyy7ZdH3EP6wQyGjQuiK1u` |
| `TWITTER_ACCESS_TOKEN` | `2092842634406400000-00PpCU5BY0c8NHB3Q2yVTnOsvuzXXq` |
| `TWITTER_ACCESS_SECRET` | `xQDaOaR3nhqf7PBTb3BXz23m7zbnXobgO4Rzj9z0RcsIJ` |
| `TWITTER_BEARER_TOKEN` | `AAAAAAAAAAAAAAAAAAAAAIkV%2FQEAAAAADaiKliGS8PWRlEBJDxm9ceZbv4w%3DcMTC8roKtbj0AghvUGsRdTprw9lOv8lkhi4R5MXGl0WntFPcWL` |

## Running
- **On GitHub Actions:** Go to **Actions** → **CFBbreaking Tweet Agent** → **Run workflow**
- **Locally:**
  ```bash
  node run.js      # Run pipeline once
  node start.js    # Run daemon on schedule
  ```
