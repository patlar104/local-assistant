# Plugin Development Guide

## Overview

Plugins (also called "adapters") extend the orchestrator with custom tools that the AI assistant can invoke. Examples include file operations, web searches, database queries, or system commands.

**Security First:** Plugins with side effects (file writes, command execution) should be **disabled by default**. The plugin system enforces this through explicit registration.

---

## Plugin Anatomy

A plugin is a Node.js module that exports a simple interface:

```javascript
module.exports = {
  name: 'plugin-name',      // Unique identifier
  async run(args) {          // Execution function
    // Your logic here
    return result;           // Return value sent to AI
  },
};
```

### Example: Echo Plugin

The simplest plugin (`orchestrator/plugins/adapters/echo.js`):

```javascript
module.exports = {
  name: 'echo',
  async run(args) {
    return { echoed: args };
  },
};
```

**Usage:** The AI can call `echo` with any arguments, and they'll be returned unchanged. Useful for testing tool calls.

---

## Registration

Add your plugin to `orchestrator/plugins/index.js`:

```javascript
const registry = new Map();

function register(name, mod, enabled = true) {
  registry.set(name, { name, enabled, run: mod.run });
}

// Register your plugin (DISABLED by default for safety)
register('my-plugin', require('./adapters/my-plugin'), false);
```

### Registration Parameters

- **`name`**: Unique identifier for the tool (must match `module.exports.name`)
- **`mod`**: The plugin module object
- **`enabled`**: Whether the plugin is active (default: `true`)

**Security Best Practice:** Start with `enabled: false` for any plugin that:
- Executes system commands
- Writes to filesystem
- Makes network requests
- Accesses sensitive data

### Example: Shell Plugin (Disabled by Default)

```javascript
// Built-in but disabled for security
register('shell', require('./adapters/shell'), false);
```

To enable after security review, change to:

```javascript
register('shell', require('./adapters/shell'), true);
```

---

## Plugin Examples

### 1. Simple Data Transform

**File:** `orchestrator/plugins/adapters/uppercase.js`

```javascript
module.exports = {
  name: 'uppercase',
  async run(args) {
    const { text = '' } = args || {};
    return { result: text.toUpperCase() };
  },
};
```

**Registration:**

```javascript
register('uppercase', require('./adapters/uppercase'), true);  // Safe, enabled
```

### 2. File System Read (Low Risk)

**File:** `orchestrator/plugins/adapters/read-file.js`

```javascript
const fs = require('fs').promises;
const path = require('path');

module.exports = {
  name: 'read-file',
  async run(args) {
    const { filePath = '' } = args || {};
    
    // Validation
    if (!filePath) {
      throw new Error('filePath_required');
    }
    
    // Security: restrict to project directory
    const safePath = path.resolve(process.cwd(), filePath);
    if (!safePath.startsWith(process.cwd())) {
      throw new Error('path_outside_project');
    }
    
    try {
      const content = await fs.readFile(safePath, 'utf8');
      return { content, path: safePath };
    } catch (err) {
      throw new Error(`read_failed: ${err.message}`);
    }
  },
};
```

**Registration:**

```javascript
register('read-file', require('./adapters/read-file'), false);  // Disabled until reviewed
```

### 3. External API Call (Medium Risk)

**File:** `orchestrator/plugins/adapters/weather.js`

```javascript
const axios = require('axios');

module.exports = {
  name: 'weather',
  async run(args) {
    const { city = 'London' } = args || {};
    
    // Use a free weather API (example)
    const apiKey = process.env.WEATHER_API_KEY;
    if (!apiKey) {
      throw new Error('weather_api_key_missing');
    }
    
    try {
      const resp = await axios.get(
        `https://api.weatherapi.com/v1/current.json`,
        {
          params: { key: apiKey, q: city },
          timeout: 5000,
        }
      );
      
      return {
        city: resp.data.location.name,
        temp_c: resp.data.current.temp_c,
        condition: resp.data.current.condition.text,
      };
    } catch (err) {
      throw new Error(`weather_api_error: ${err.message}`);
    }
  },
};
```

**Registration:**

```javascript
register('weather', require('./adapters/weather'), false);  // Disabled by default (external API)
```

---

## Error Handling

Plugins should throw descriptive errors that `tool-runner.js` can catch and report to the AI:

### Good Error Handling

```javascript
module.exports = {
  name: 'divide',
  async run(args) {
    const { a, b } = args || {};
    
    // Validate inputs
    if (typeof a !== 'number' || typeof b !== 'number') {
      throw new Error('invalid_inputs: a and b must be numbers');
    }
    
    if (b === 0) {
      throw new Error('division_by_zero');
    }
    
    return { result: a / b };
  },
};
```

### Error Flow

1. Plugin throws error: `throw new Error('descriptive_message')`
2. `tool-runner.js` catches it: `{ name: 'plugin-name', error: 'descriptive_message' }`
3. Error sent to AI in tool results
4. AI can inform user or retry with different inputs

---

## Security Best Practices

### 1. Intent Logging

All tool calls are logged via `intent-logger.js` **before execution**:

```javascript
const { logIntent, createToolIntent } = require('./intent-logger');

// From tool-runner.js
const intent = createToolIntent(name, args, enabled);
logIntent(intent);  // Writes to data/logs/intent.jsonl
```

**Log format:**

```json
{
  "timestamp": "2025-11-02T10:30:00.000Z",
  "action": "tool_call",
  "tool": "shell",
  "inputs": { "cmd": "dir" },
  "enabled": false,
  "expectedOutputs": "Error: tool disabled",
  "sideEffects": ["Execute system command", "May modify files/registry", "HIGH RISK"]
}
```

### 2. Side Effect Classification

Define side effects in `intent-logger.js`:

```javascript
function getSideEffects(toolName) {
  const effects = {
    shell: ['Execute system command', 'May modify files/registry', 'HIGH RISK'],
    'file-search': ['Read filesystem metadata', 'LOW RISK'],
    echo: ['None', 'SAFE'],
    'your-plugin': ['Describe side effects', 'RISK LEVEL'],
  };
  return effects[toolName] || ['Unknown side effects', 'MEDIUM RISK'];
}
```

### 3. Input Validation

Always validate and sanitize inputs:

```javascript
async run(args) {
  const { userId = '' } = args || {};
  
  // Type checking
  if (typeof userId !== 'string') {
    throw new Error('userId must be string');
  }
  
  // Format validation
  if (!/^[a-z0-9_-]+$/i.test(userId)) {
    throw new Error('invalid_userId_format');
  }
  
  // Continue with validated input
}
```

### 4. Path Traversal Prevention

For filesystem operations, restrict to safe directories:

```javascript
const path = require('path');

async run(args) {
  const { filePath } = args || {};
  const safePath = path.resolve(process.cwd(), filePath);
  
  // Ensure path is within project
  if (!safePath.startsWith(process.cwd())) {
    throw new Error('path_outside_project');
  }
  
  // Safe to proceed
}
```

### 5. Timeout Protection

Prevent infinite operations:

```javascript
async run(args) {
  const { url } = args || {};
  
  // Use timeout on external calls
  const response = await axios.get(url, {
    timeout: 5000,  // 5 second timeout
  });
  
  return response.data;
}
```

---

## Testing Your Plugin

### 1. Direct Test

Create a simple test file:

**`tests/plugin.my-plugin.test.js`**

```javascript
const { test } = require('node:test');
const assert = require('node:assert');
const myPlugin = require('../orchestrator/plugins/adapters/my-plugin');

test('my-plugin returns expected result', async () => {
  const result = await myPlugin.run({ input: 'test' });
  assert.equal(result.output, 'expected');
});

test('my-plugin handles invalid input', async () => {
  await assert.rejects(
    async () => await myPlugin.run({ input: null }),
    { message: /invalid_input/ }
  );
});
```

Run with:

```powershell
node --test tests/plugin.my-plugin.test.js
```

### 2. Integration Test via UI

1. Register your plugin with `enabled: true`
2. Start orchestrator: `npm run dev`
3. Start Python runner: `python python_runner/app.py`
4. Open UI: http://127.0.0.1:3030
5. Ask AI to use your tool: "Use my-plugin with input 'test'"

### 3. Check Intent Logs

After testing, verify logging:

```powershell
Get-Content data\logs\intent.jsonl | Select-Object -Last 5
```

---

## Advanced Patterns

### Stateful Plugin

Use closure to maintain state:

```javascript
function createCachePlugin() {
  const cache = new Map();
  
  return {
    name: 'cache',
    async run(args) {
      const { action, key, value } = args || {};
      
      if (action === 'set') {
        cache.set(key, value);
        return { stored: key };
      } else if (action === 'get') {
        return { value: cache.get(key) };
      } else {
        throw new Error('invalid_action');
      }
    },
  };
}

module.exports = createCachePlugin();
```

### Async Plugin with Progress

For long-running tasks:

```javascript
const EventEmitter = require('events');

module.exports = {
  name: 'batch-process',
  async run(args) {
    const { items = [] } = args || {};
    const results = [];
    
    for (let i = 0; i < items.length; i++) {
      // Process item
      const result = await processItem(items[i]);
      results.push(result);
      
      // Log progress (visible in orchestrator console)
      console.log(`[batch-process] ${i + 1}/${items.length} complete`);
    }
    
    return { processed: results.length, results };
  },
};
```

### Plugin with Configuration

Load config from environment:

```javascript
module.exports = {
  name: 'database',
  async run(args) {
    const dbPath = process.env.DB_PATH || './data/app.db';
    const maxResults = parseInt(process.env.DB_MAX_RESULTS || '100', 10);
    
    // Use config in plugin logic
    const results = await queryDatabase(dbPath, args.query, maxResults);
    return { results };
  },
};
```

---

## Plugin Lifecycle

```
1. Registration (orchestrator/plugins/index.js)
   ↓
2. AI decides to call tool
   ↓
3. Intent logged (intent-logger.js)
   ↓
4. Enabled check (plugins.has(name))
   ↓
5. Plugin execution (plugins.run(name, args))
   ↓
6. Result or error returned
   ↓
7. Result sent to AI via tool-runner.js
```

---

## Security Checklist

Before enabling a plugin:

- [ ] Input validation implemented
- [ ] Error handling covers all edge cases
- [ ] Timeout protection for external calls
- [ ] Path traversal protection (if filesystem access)
- [ ] Side effects documented in `intent-logger.js`
- [ ] Plugin tested with invalid/malicious inputs
- [ ] Intent logging verified
- [ ] Default state is `enabled: false`

---

## See Also

- [Debugging Guide](./DEBUGGING.md) - Troubleshooting plugin issues
- [Model Configuration](./MODEL_CONFIGURATION.md) - Configuring AI to use tools
- Existing plugins: `orchestrator/plugins/adapters/`
- Tool runner: `orchestrator/lib/tool-runner.js`
- Intent logger: `orchestrator/lib/intent-logger.js`
