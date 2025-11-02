# Copilot Instructions for Local Assistant

## Architecture Overview

This is a **modular, offline-first AI assistant** with three core components that communicate over HTTP:

1. **Node.js Orchestrator** (`orchestrator/`) - Express server handling chat routing, tool execution, memory injection, and static UI serving
2. **Python Model Runner** (`python_runner/`) - FastAPI backend for LLM inference (supports LM Studio, llama.cpp, or stub mode)
3. **SQLite Memory Store** (`orchestrator/memory/`) - Optional encrypted persistence with libsodium

**Critical Data Flow**: UI → `/chat` → memory injection → Python `/generate` → tool calls → response formatting

## Windows-Specific Development Patterns

- **PowerShell Scripts**: Use `scripts/*.ps1` for process management. The watchdog auto-restarts Python via `restart-runner.ps1`
- **Dual Terminal Workflow**: Always run orchestrator (port 3030) and Python runner (port 8000) in separate terminals
- **Virtual Environment**: Python components require `.venv` activation before running
- **Process Monitoring**: Watchdog (`orchestrator/lib/watchdog.js`) monitors Python health via `/health/beat` endpoint

## Essential Commands

```powershell
# Development startup (requires 2 terminals)
# Terminal 1:
. .\.venv\Scripts\Activate.ps1
python python_runner/app.py

# Terminal 2: 
npm run dev  # Uses nodemon for auto-reload

# Single run:
npm start    # Production mode
npm test     # Minimal health check only
```

## Plugin System Conventions

**Plugin Registry** (`orchestrator/plugins/index.js`):
- Plugins are **disabled by default** for security (especially `shell`)
- Use `register(name, module, enabled)` to add new tools
- Tool execution is logged via `intent-logger.js` for debugging
- Tools receive `args` object and return results synchronously/async

**Security Pattern**: Shell execution is intentionally disabled. Enable only after security review.

## Memory Architecture

**Encryption**: If `ENC_KEY` is set in `.env`, all memory content uses libsodium secretbox with KDF
**Graceful Degradation**: Missing libsodium or better-sqlite3 disables memory without crashing
**Memory Injection**: Recent memories are prepended to messages as system context in `chat.js`

Example memory write from Python:
```python
# In Python response
"memoryWrites": [{"key": "global", "type": "note", "content": "User prefers concise responses"}]
```

## Configuration Patterns

**Environment Variables** (`.env` template available):
- `ORCH_PORT=3030` / `PY_PORT=8000` - Service ports
- `MODEL_PATH` - Path to .gguf file for llama.cpp
- `LM_STUDIO_URL=http://127.0.0.1:1234/v1` - LM Studio integration
- `ENC_KEY` - Enables memory encryption
- `MAX_CONCURRENT_REQUESTS=3` - Request queue limiting

**Config Loading**: `orchestrator/lib/config.js` handles dotenv + fallbacks with validation

## Error Handling & Recovery

**Checkpoint System**: Python runner saves request state before/during/after inference for crash recovery
**Request Queue**: Orchestrator limits concurrent requests to prevent resource exhaustion  
**Health Monitoring**: Watchdog restarts Python on timeout/failure (max 5 attempts)
**Graceful Failures**: Missing dependencies cause warnings, not crashes

## Testing & CI

**Minimal Test Suite**: Uses Node.js built-in test runner (`node --test`)
**GitHub Actions**: Windows-only CI with lint/format/test pipeline
**Health Endpoints**: `/health` (simple) and `/health/beat` (detailed telemetry)

## Integration Points

**LM Studio**: OpenAI-compatible `/chat/completions` with thread limits and web search support
**llama.cpp**: Direct Python bindings with configurable context window
**Request Flow**: Express → Python HTTP → (Optional) Tool Execution → Memory Storage

## File Naming Conventions

- `orchestrator/*.js` - Main application logic
- `orchestrator/lib/*.js` - Shared utilities and middleware  
- `orchestrator/routes/*.js` - Express route handlers
- `scripts/*.ps1` - Windows process management
- `data/` - Runtime data (logs, checkpoints, SQLite DB)

When modifying plugins, always check the enabled flag in `plugins/index.js`. When adding new environment variables, update both `.env.template` and `lib/config.js`.

## Comprehensive Documentation

For detailed guidance on specific topics, refer to:

- **[docs/MODEL_CONFIGURATION.md](../docs/MODEL_CONFIGURATION.md)** - LM Studio vs llama.cpp comparison, GPU offloading (`n_gpu_layers`), performance tuning, model selection guide
- **[docs/PLUGIN_DEVELOPMENT.md](../docs/PLUGIN_DEVELOPMENT.md)** - Plugin anatomy, registration patterns, security best practices, error handling, intent logging
- **[docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md)** - NSSM service installation, auto-start configuration, backup strategies, data persistence, security hardening
- **[docs/DEBUGGING.md](../docs/DEBUGGING.md)** - Systematic troubleshooting workflow, log locations (`data/logs/`), health endpoints, common error scenarios
- **[docs/LM_STUDIO.md](../docs/LM_STUDIO.md)** - LM Studio API integration, debug mode, web search, token usage monitoring, GPU configuration
