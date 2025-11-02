const axios = require('axios');
const config = require('./config');

/**
 * Check for incomplete checkpoints and attempt recovery.
 */
async function recoverCheckpoints() {
  try {
    const resp = await axios.get(`${config.PY_BASE_URL}/checkpoints/incomplete`, { timeout: 5000 });
    const incomplete = resp.data || [];

    if (incomplete.length === 0) {
      console.log('[checkpoint-recovery] No incomplete requests found');
      return [];
    }

    console.log(`[checkpoint-recovery] Found ${incomplete.length} incomplete request(s)`);

    // For now, just log them; future: retry or notify user
    incomplete.forEach((cp) => {
      console.log(
        `  - ID: ${cp.request_id}, prompt: "${cp.prompt}", age: ${Math.round((Date.now() - cp.created_at * 1000) / 1000)}s`
      );
    });

    return incomplete;
  } catch (err) {
    console.warn('[checkpoint-recovery] Could not fetch checkpoints:', err.message);
    return [];
  }
}

module.exports = { recoverCheckpoints };
