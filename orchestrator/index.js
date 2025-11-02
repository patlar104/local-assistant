const path = require('path');
const express = require('express');
const axios = require('axios');
const config = require('./lib/config');
const Watchdog = require('./lib/watchdog');
const { recoverCheckpoints } = require('./lib/checkpoint-recovery');

// Lazy-load memory so missing native deps won't crash basic server
let memory;
try {
  memory = require('./memory/sqlite');
} catch (e) {
  console.warn('[memory] module unavailable, continuing without persistent memory:', e.message);
  memory = {
    available: false,
    init: async () => false,
    getRecent: async () => [],
    put: async () => void 0,
  };
}

const plugins = require('./plugins');
const createChatRouter = require('./routes/chat');
const healthRouter = require('./routes/health');

const app = express();
app.use(express.json({ limit: '1mb' }));

// Minimal CORS for local UI
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', 'http://localhost');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Serve static UI
const uiDir = path.resolve(__dirname, '..', 'ui', 'public');
app.use('/', express.static(uiDir));

// Routes
app.use('/health', healthRouter);
app.use('/chat', createChatRouter({ axios, config, memory, plugins }));

// Export app for tests
module.exports = { app };

if (require.main === module) {
  (async () => {
    try {
      await memory.init?.(config);
    } catch (e) {
      console.warn('[memory] init failed:', e.message);
    }

    // Check for incomplete requests from previous crashes
    await recoverCheckpoints();

    const server = app.listen(config.ORCH_PORT, () => {
      console.log(`[orchestrator] listening on http://127.0.0.1:${config.ORCH_PORT}`);
      console.log(`[orchestrator] expecting python runner at ${config.PY_BASE_URL}`);

      // Start watchdog to monitor Python runner health
      const watchdog = new Watchdog(config);
      watchdog.start();
    });
    server.on('error', (err) => {
      console.error('[orchestrator] server error:', err);
    });
  })();
}
