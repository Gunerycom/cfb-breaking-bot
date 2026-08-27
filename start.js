'use strict';

require('dotenv').config();
const cron = require('node-cron');
const { runPipeline } = require('./src/agent');

// ── Schedule: every 24 hours at 06:00 local time ────────────────────────────
// Also runs immediately on startup so you don't wait 24h for first run.
const CRON_EXPRESSION = '0 6 * * *'; // 06:00 every day

console.log('[@CFBbreaking] Scheduler starting…');
console.log(`  Cron: "${CRON_EXPRESSION}" (daily at 06:00)`);
console.log('  Running pipeline immediately on startup…\n');

// Immediate run on startup
runPipeline().catch(console.error);

// Daily scheduled run
cron.schedule(CRON_EXPRESSION, () => {
  console.log(`\n[scheduler] Cron triggered at ${new Date().toISOString()}`);
  runPipeline().catch(console.error);
});

console.log('[@CFBbreaking] Scheduler is running. Press Ctrl+C to stop.');
