# Debugging Guide

## Overview

This guide provides a systematic approach to troubleshooting Local Assistant's dual-service architecture. Follow the steps in order, starting from the user-facing UI and working down through the layers.

---

## Debugging Workflow

### Step 1: Check the UI

**Location:** http://127.0.0.1:3030

#### Symptoms & Solutions

| Symptom | Cause | Solution |
|---------|-------|----------|
| "Error talking to orchestrator" | Orchestrator not running | Start orchestrator: `npm run dev` or `npm start` |
| Page doesn't load | Wrong URL or port | Verify `ORCH_PORT=3030` in `.env`, check `netstat -ano \| findstr 3030` |
| Blank response | Python runner not responding | Continue to Step 2 |
| Slow responses | Model inference slow | See [Model Configuration](./MODEL_CONFIGURATION.md) for tuning |

#### Quick UI Test

```powershell
# Test orchestrator is serving UI
Invoke-RestMethod -Uri "http://127.0.0.1:3030/health"
# Expected: { "status": "ok" }
```

---

### Step 2: Check the Orchestrator Console

**Location:** Terminal running `npm run dev` or service logs at `data/logs/orchestrator-stdout.log`

#### Common Error Messages

**"python runner unavailable"**

```json
{
  "error": "python runner unavailable",
  "hint": "Start python runner at http://127.0.0.1:8000"
}
```

**Cause:** Python runner is not running or not reachable.

**Solution:**

```powershell
# Check if Python runner is running
Invoke-RestMethod -Uri "http://127.0.0.1:8000/health"

# If not, start it:
. .\.venv\Scripts\Activate.ps1
python python_runner/app.py
```

---

**"context_too_long"**

```json
{
  "error": "context_too_long",
  "estimated_tokens": 3500,
  "max_tokens": 2048,
  "hint": "Reduce message history or shorten prompts"
}
```

**Cause:** Input messages exceed `MAX_CONTEXT_TOKENS` limit.

**Solution:**

```powershell
# Option 1: Increase limit in .env
$env:MAX_CONTEXT_TOKENS = 4096

# Option 2: Reduce conversation history in UI
# (Clear messages and start new conversation)

# Restart orchestrator
npm run dev
```

---

**"tool_disabled"**

```json
{
  "name": "shell",
  "error": "tool_disabled"
}
```

**Cause:** Plugin is registered but disabled in `orchestrator/plugins/index.js`.

**Solution:**

```javascript
// Edit orchestrator/plugins/index.js
register('shell', require('./adapters/shell'), true);  // Enable (security review first!)
```

Restart orchestrator after editing.

---

**"Queue full" or timeout**

```
[request-queue] Queue full, request delayed
```

**Cause:** Too many concurrent requests. Limited by `MAX_CONCURRENT_REQUESTS` (default: 3).

**Solution:**

```powershell
# Increase limit in .env (if system can handle it)
$env:MAX_CONCURRENT_REQUESTS = 5

# Or wait for current requests to complete
```

---

### Step 3: Check the Python Runner Console

**Location:** Terminal running `python python_runner/app.py` or service logs at `data/logs/python-stdout.log`

#### Common Error Messages

**"LM Studio error"**

```
(LM Studio error: Connection refused)
```

**Cause:** LM Studio is not running or URL is incorrect.

**Solution:**

```powershell
# Verify LM Studio is running
Invoke-RestMethod -Uri "http://127.0.0.1:1234/v1/models"

# Check .env configuration
Get-Content .env | Select-String "LM_STUDIO_URL"

# Start LM Studio and ensure a model is loaded (green indicator)
```

---

**"CUDA out of memory"** (llama.cpp)

```
RuntimeError: CUDA out of memory
```

**Cause:** Too many GPU layers offloaded or context window too large.

**Solution:**

```powershell
# Reduce GPU layers in .env
$env:GPU_LAYERS = 25  # Down from 35

# Or reduce context window
$env:CONTEXT_WINDOW = 1024  # Down from 2048

# Restart Python runner
python python_runner/app.py
```

See [Model Configuration](./MODEL_CONFIGURATION.md) for detailed GPU tuning.

---

**"Model file not found"** (llama.cpp)

```
FileNotFoundError: [Errno 2] No such file or directory: 'C:\\models\\...'
```

**Cause:** `MODEL_PATH` points to non-existent file.

**Solution:**

```powershell
# Verify model file exists
Test-Path $env:MODEL_PATH

# If not, download a .gguf model or fix path in .env
$env:MODEL_PATH = "C:\correct\path\to\model.gguf"
```

---

**"System overloaded: RAM critical"**

```
HTTPException: 503 System overloaded: RAM warning: 92% used
```

**Cause:** System RAM usage exceeds 90%, detected by telemetry.

**Solution:**

```powershell
# Check current RAM usage
Get-Process | Sort-Object WS -Descending | Select-Object -First 10 Name, @{Name="RAM(MB)";Expression={[math]::Round($_.WS/1MB)}}

# Close unnecessary applications or reduce model size
# See MODEL_CONFIGURATION.md for smaller models
```

---

#### Enable Debug Logging (LM Studio)

For verbose request/response logging:

```powershell
$env:LM_STUDIO_DEBUG = "true"
python python_runner/app.py
```

**Debug output example:**

```
[LM Studio] Request to openai/gpt-oss-20b:
  Messages: 3
  Max tokens: 512
  Threads: 2
  Web search: false
[LM Studio] Response:
  Prompt tokens: 145
  Completion tokens: 87
  Total tokens: 232
  Finish reason: stop
```

---

#### Enable llama.cpp Verbose Mode

```powershell
$env:LLAMA_VERBOSE = "true"
python python_runner/app.py
```

Shows model loading, layer offloading, and inference stats.

---

### Step 4: Check System Logs

#### **Intent Log** - Tool Call Audit Trail

**Location:** `data/logs/intent.jsonl`

**Purpose:** Records all tool calls before execution for security and debugging.

```powershell
# View recent tool calls
Get-Content data\logs\intent.jsonl | Select-Object -Last 10 | ConvertFrom-Json | Format-List

# Search for specific tool
Get-Content data\logs\intent.jsonl | ConvertFrom-Json | Where-Object { $_.tool -eq 'shell' }

# Check for disabled tool attempts
Get-Content data\logs\intent.jsonl | ConvertFrom-Json | Where-Object { $_.enabled -eq $false }
```

**Example entry:**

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

---

#### **Restart Log** - Watchdog Activity

**Location:** `data/logs/restarts.jsonl`

**Purpose:** Tracks when the watchdog auto-restarts the Python runner.

```powershell
# View recent restarts
Get-Content data\logs\restarts.jsonl | Select-Object -Last 10 | ConvertFrom-Json | Format-List

# Count restarts today
$today = Get-Date -Format "yyyy-MM-dd"
Get-Content data\logs\restarts.jsonl | ConvertFrom-Json | Where-Object { $_.timestamp -like "$today*" } | Measure-Object
```

**Example entry:**

```json
{
  "timestamp": "2025-11-02T10:35:00.000Z",
  "reason": "auto_restart",
  "error": "ECONNREFUSED",
  "restartAttempts": 1
}
```

**Common restart reasons:**

- `auto_restart` - Python runner became unresponsive
- `max_attempts_exceeded` - Failed to restart 5 times (manual intervention needed)

**Solution for frequent restarts:**

```powershell
# Check Python logs for root cause
Get-Content data\logs\python-stderr.log -Tail 50

# Common causes:
# 1. LM Studio crashed
# 2. Model loading failed
# 3. CUDA/GPU errors
# 4. Out of memory
```

---

#### **Checkpoint Database** - Request Recovery

**Location:** `data/checkpoints/state.db` (SQLite)

**Purpose:** Saves request state for crash recovery. See incomplete requests via API.

```powershell
# Check for incomplete requests
Invoke-RestMethod -Uri "http://127.0.0.1:8000/checkpoints/incomplete"
```

**Example response:**

```json
[
  {
    "request_id": "abc-123",
    "prompt": "Explain quantum computing...",
    "status": "failed",
    "partial_output": "ERROR: CUDA out of memory",
    "timestamp": "2025-11-02T10:30:00.000Z"
  }
]
```

**Recovery from crashed request:**

1. Identify the failed request from `/checkpoints/incomplete`
2. Check `partial_output` for error details
3. Fix underlying issue (memory, model, etc.)
4. Retry the original prompt

---

### Step 5: Health Endpoints

#### Orchestrator Health Check

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:3030/health"
```

**Expected response:**

```json
{
  "status": "ok"
}
```

**If unreachable:**

- Orchestrator not running: `npm run dev`
- Port conflict: Check `ORCH_PORT` in `.env` and verify with `netstat -ano | findstr 3030`

---

#### Python Runner Health Check (Detailed)

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:8000/health/beat"
```

**Expected response:**

```json
{
  "status": "ok",
  "uptime_seconds": 1234,
  "backend": "lm_studio",
  "memory": {
    "used_mb": 4500,
    "total_mb": 16000,
    "percent": 28
  },
  "cpu": {
    "percent": 12
  },
  "disk": {
    "used_gb": 450,
    "total_gb": 1000,
    "percent": 45
  },
  "warnings": []
}
```

**Warning states:**

```json
{
  "status": "warning",
  "warnings": [
    "RAM warning: 92% used",
    "CPU critical: 98% used",
    "Disk warning: 88% used"
  ]
}
```

**Thresholds:**

- RAM: Warning at 90%, Critical at 95%
- CPU: Warning at 80%, Critical at 95%
- Disk: Warning at 85%, Critical at 95%

**Response to warnings:**

```powershell
# High RAM - reduce model size or context window
$env:CONTEXT_WINDOW = 1024

# High CPU - check for runaway processes
Get-Process | Sort-Object CPU -Descending | Select-Object -First 10

# High Disk - check log rotation and cleanup old backups
Get-ChildItem data\logs -Recurse | Where-Object { $_.Length -gt 100MB }
```

---

## Advanced Debugging Techniques

### Enable Verbose Logging Everywhere

**`.env` configuration:**

```env
# Python runner
LM_STUDIO_DEBUG=true
LLAMA_VERBOSE=true

# Node.js (set in terminal)
$env:NODE_ENV = "development"
$env:DEBUG = "*"
```

Restart both services after changes.

---

### Monitor Real-Time Logs

**Orchestrator:**

```powershell
# Development mode
npm run dev

# Production service
Get-Content data\logs\orchestrator-stdout.log -Wait -Tail 20
```

**Python Runner:**

```powershell
# Development mode
python python_runner/app.py

# Production service
Get-Content data\logs\python-stdout.log -Wait -Tail 20
```

---

### GPU Monitoring (NVIDIA)

```powershell
# One-time check
nvidia-smi

# Continuous monitoring (updates every 2 seconds)
nvidia-smi --query-gpu=utilization.gpu,utilization.memory,memory.used,memory.free,temperature.gpu --format=csv --loop=2

# Or use built-in script
.\scripts\check-gpu.ps1
```

**Ideal GPU metrics:**

- **Utilization:** 70-95% during inference
- **Memory:** 60-80% used (leave headroom)
- **Temperature:** <85°C

---

### Network Diagnostics

```powershell
# Check services are listening on correct ports
netstat -ano | findstr "3030 8000"

# Expected output:
# TCP    127.0.0.1:3030    0.0.0.0:0    LISTENING    <PID>
# TCP    127.0.0.1:8000    0.0.0.0:0    LISTENING    <PID>

# Test connectivity from orchestrator to Python
Test-NetConnection -ComputerName 127.0.0.1 -Port 8000
```

---

### Memory Debugging

If memory/encryption issues occur:

```powershell
# Check if memory.db exists and is accessible
Test-Path data\memory.db

# Verify libsodium is installed
python -c "import nacl; print('libsodium OK')"

# Test memory without encryption (disable ENC_KEY temporarily)
$env:ENC_KEY = ""
npm run dev
```

---

## Common Issue Scenarios

### Scenario 1: "Everything is running but UI shows errors"

**Checklist:**

1. Orchestrator health: `Invoke-RestMethod http://127.0.0.1:3030/health` ✅
2. Python health: `Invoke-RestMethod http://127.0.0.1:8000/health` ✅
3. LM Studio loaded model: Check LM Studio UI (green indicator) ❌

**Solution:** Load a model in LM Studio (bottom-left "Load Model" button).

---

### Scenario 2: "Inference is extremely slow"

**Checklist:**

1. GPU offload enabled: `$env:GPU_LAYERS` > 0 ✅
2. GPU utilization: `nvidia-smi` shows >70% ❌
3. Context window: `$env:CONTEXT_WINDOW` reasonable ✅

**Solution:** Increase GPU layers or check for CPU bottleneck (see [Model Configuration](./MODEL_CONFIGURATION.md)).

---

### Scenario 3: "Service won't start after reboot"

**Checklist:**

1. Service installed: `Get-Service LocalAssistant-*` ✅
2. Service status: Shows "Running" ❌
3. Logs: `data\logs\python-stderr.log` has errors ✅

**Solution:**

```powershell
# Check startup logs
Get-Content data\logs\python-stderr.log -Tail 50

# Common issue: Model file path incorrect after drive remount
# Fix MODEL_PATH in .env and restart service
Restart-Service LocalAssistant-Python
```

---

### Scenario 4: "Memory not persisting between sessions"

**Checklist:**

1. `ENC_KEY` set in `.env` ✅
2. `memory.db` exists: `Test-Path data\memory.db` ✅
3. Memory enabled in UI: Checkbox is checked ❌

**Solution:** Enable "Use Memory" checkbox in UI when sending messages.

---

### Scenario 5: "Tool calls not working"

**Checklist:**

1. Plugin registered: Check `orchestrator/plugins/index.js` ✅
2. Plugin enabled: `enabled: true` in registration ❌
3. Intent log shows attempts: `Get-Content data\logs\intent.jsonl` ✅

**Solution:**

```javascript
// Edit orchestrator/plugins/index.js
register('my-tool', require('./adapters/my-tool'), true);
```

Restart orchestrator.

---

## Diagnostic Commands Summary

```powershell
# Health checks
Invoke-RestMethod http://127.0.0.1:3030/health
Invoke-RestMethod http://127.0.0.1:8000/health/beat

# Log inspection
Get-Content data\logs\intent.jsonl -Tail 10 | ConvertFrom-Json
Get-Content data\logs\restarts.jsonl -Tail 10 | ConvertFrom-Json
Get-Content data\logs\orchestrator-stdout.log -Tail 20
Get-Content data\logs\python-stdout.log -Tail 20

# Checkpoint recovery
Invoke-RestMethod http://127.0.0.1:8000/checkpoints/incomplete

# System monitoring
nvidia-smi
Get-Process | Sort-Object WS -Descending | Select-Object -First 10
netstat -ano | findstr "3030 8000"

# Service management (production)
Get-Service LocalAssistant-*
Restart-Service LocalAssistant-Python
Restart-Service LocalAssistant-Orchestrator
```

---

## Getting Help

If you're still stuck after following this guide:

1. **Gather diagnostic info:**
   - Last 50 lines of each log file
   - Output of health endpoints
   - `.env` configuration (redact sensitive values)
   - GPU info: `nvidia-smi`

2. **Check existing issues:**
   - Review `STATUS.md` for known issues
   - Check GitHub issues (if open-sourced)

3. **Create detailed bug report:**
   - Steps to reproduce
   - Expected vs actual behavior
   - Full diagnostic output
   - System specs (Windows version, GPU, RAM)

---

## See Also

- [Model Configuration](./MODEL_CONFIGURATION.md) - Performance tuning
- [Plugin Development](./PLUGIN_DEVELOPMENT.md) - Tool troubleshooting
- [Deployment Guide](./DEPLOYMENT.md) - Production service management
- [LM Studio Integration](./LM_STUDIO.md) - LM Studio-specific debugging
