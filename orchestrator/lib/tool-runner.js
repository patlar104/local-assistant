const { logIntent, createToolIntent } = require('./intent-logger');

async function run(toolCalls, plugins) {
  const results = [];
  for (const call of toolCalls) {
    const { name, arguments: args } = call || {};
    if (!name || !plugins.has(name)) {
      results.push({ name, error: 'unknown_tool' });
      continue;
    }

    // Log intent before execution
    const enabled = plugins.has(name);
    const intent = createToolIntent(name, args, enabled);
    logIntent(intent);

    try {
      const out = await plugins.run(name, args || {});
      results.push({ name, ok: true, result: out });
    } catch (e) {
      results.push({ name, error: e.message || 'tool_error' });
    }
  }
  return results;
}

module.exports = { run };
