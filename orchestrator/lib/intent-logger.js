const fs = require('fs');
const path = require('path');

const LOG_DIR = path.resolve(process.cwd(), 'data', 'logs');
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

const INTENT_LOG = path.join(LOG_DIR, 'intent.jsonl');

/**
 * Log structured intent before executing an action.
 * @param {Object} intent - { action, inputs, expectedOutputs, sideEffects, timestamp }
 */
function logIntent(intent) {
  const entry = {
    timestamp: new Date().toISOString(),
    ...intent,
  };

  try {
    fs.appendFileSync(INTENT_LOG, JSON.stringify(entry) + '\n', 'utf8');
  } catch (err) {
    console.error('[intent-logger] Failed to write:', err.message);
  }
}

/**
 * Generate intent summary for a tool call.
 */
function createToolIntent(toolName, args, enabled) {
  return {
    action: 'tool_call',
    tool: toolName,
    inputs: args,
    enabled,
    expectedOutputs: enabled ? 'Tool execution result' : 'Error: tool disabled',
    sideEffects: getSideEffects(toolName),
  };
}

function getSideEffects(toolName) {
  const effects = {
    shell: ['Execute system command', 'May modify files/registry', 'HIGH RISK'],
    'file-search': ['Read filesystem metadata', 'LOW RISK'],
    echo: ['None', 'SAFE'],
  };
  return effects[toolName] || ['Unknown side effects', 'MEDIUM RISK'];
}

module.exports = { logIntent, createToolIntent };
