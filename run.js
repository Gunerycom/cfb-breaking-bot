'use strict';

require('dotenv').config();
const { runPipeline } = require('./src/agent');

// One-shot run — use this to test or trigger manually
(async () => {
  await runPipeline();
})();
