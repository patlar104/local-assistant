# Local Assistant - System Status

**Last Updated:** $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")

## ✅ Core Features

- **LM Studio Integration**: Connected (openai/gpt-oss-20b)
- **GPU Acceleration**: NVIDIA RTX 4060 Laptop GPU (8GB VRAM)
- **Crash Recovery**: Watchdog monitoring enabled (5s poll, 30s timeout)
- **Checkpointing**: SQLite-based (data/checkpoints/state.db)
- **Memory Store**: Encrypted SQLite (data/memory.db) with libsodium
- **Request Queue**: Max 3 concurrent requests
- **Context Limits**: 2048 tokens
- **Thread Limits**: 2 threads (enforced in LM Studio calls)
- **Resource Checks**: Rejects requests if RAM >90% or CPU >90%
- **Telemetry**: psutil monitoring (CPU%, RAM, threads)

## 📊 System Configuration

```
GPU: NVIDIA GeForce RTX 4060 Laptop GPU
VRAM: 8 GB (currently using ~6 GB)
Model: openai/gpt-oss-20b
Orchestrator: http://127.0.0.1:3030
Python Runner: http://127.0.0.1:8000
LM Studio: http://127.0.0.1:1234/v1
```

## 🔧 Environment Variables

```
ORCH_PORT=3030
PY_PORT=8000
LM_STUDIO_URL=http://127.0.0.1:1234/v1
MAX_CONTEXT_TOKENS=2048
MAX_OUTPUT_TOKENS=512
THREAD_LIMIT=2
CHECKPOINT_ENABLED=true
TELEMETRY_ENABLED=true
```

## 📁 Data Files

- `data/checkpoints/state.db` - Request checkpoints for crash recovery
- `data/memory.db` - Encrypted long-term memory (better-sqlite3)
- `data/logs/restarts.jsonl` - Watchdog restart history

## 🧪 Testing

Run crash recovery test:

```powershell
.\scripts\test-crash-recovery.ps1
```

Check GPU usage:

```powershell
.\scripts\check-gpu.ps1
```

Monitor system resources:

```powershell
.\scripts\monitor-system.ps1
```

## 🔌 Plugins

- **echo**: ✅ Enabled (testing)
- **shell**: ❌ Disabled (security)
- **file-search**: ❌ Disabled (placeholder)

## 📝 Health Checks

Orchestrator: `Invoke-RestMethod http://127.0.0.1:3030/health`
Python Runner: `Invoke-RestMethod http://127.0.0.1:8000/health/beat`
Request Queue: `Invoke-RestMethod http://127.0.0.1:3030/chat/stats`

## 🚀 Quick Start

```powershell
# Terminal 1: Python Runner
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd 'c:\Users\boypa\local-assistant'; `$env:DATA_DIR='c:\Users\boypa\local-assistant\data'; `$env:LM_STUDIO_URL='http://127.0.0.1:1234/v1'; C:/Users/boypa/local-assistant/.venv/Scripts/python.exe python_runner/app.py"

# Terminal 2: Orchestrator
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd 'c:\Users\boypa\local-assistant'; `$env:PYTHON_RUNNER_URL='http://127.0.0.1:8000'; node orchestrator/index.js"

# Open UI
Start-Process http://127.0.0.1:3030/
```

## 📚 Next Steps

1. Test crash recovery: `.\scripts\test-crash-recovery.ps1`
2. Add more plugins (enable file-search, create custom adapters)
3. Tune context window based on GPU memory usage
4. Create Kernel-Power 41 diagnostics runbook
5. Set up system metrics correlation after crashes
