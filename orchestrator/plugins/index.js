const registry = new Map();

function register(name, mod, enabled = true) {
  registry.set(name, { name, enabled, run: mod.run });
}

// Built-in adapters
register('echo', require('./adapters/echo'), true);
register('shell', require('./adapters/shell'), false); // disabled by default
register('file-search', require('./adapters/file-search'), false);

function has(name) {
  const ent = registry.get(name);
  return !!ent && ent.enabled;
}

async function run(name, args) {
  const ent = registry.get(name);
  if (!ent) {
    throw new Error('tool_not_found');
  }
  if (!ent.enabled) {
    throw new Error('tool_disabled');
  }
  return ent.run(args);
}

function list() {
  return Array.from(registry.values()).map(({ name, enabled }) => ({ name, enabled }));
}

module.exports = { register, has, run, list, has: (name) => has(name) };
