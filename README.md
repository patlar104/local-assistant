# Local Assistant (Windows-native, offline-first)

A modular, privacy-respecting AI assistant that runs entirely on your PC. No cloud calls. Components:

- Node.js orchestrator: routing, tool calls, memory injection, static UI
- Python model runner: FastAPI wrapper around local models (optional llama.cpp)
- Encrypted SQLite memory store (app-layer encryption, optional)
- Simple local web UI (chat + verification)
- Plugin system (adapters: echo, shell [disabled], file-search)

## Requirements

- Windows 11
- VS Code Insiders (recommended)
- Node.js 20 LTS
- Python 3.11

## Quick start

```powershell
# 1) Copy environment template
Copy-Item .env.template .env

# 2) (Optional) Configure model backend in .env
# For LM Studio: set LM_STUDIO_URL=http://127.0.0.1:1234/v1
# For llama.cpp: set MODEL_PATH to a local .gguf file

# 3) Install Node dev tool (dev uses nodemon)
npm install

# 4) Start Python runner (in a new terminal)
py -3.11 -m venv .venv
. .\.venv\Scripts\Activate.ps1
pip install -r python_runner/requirements.txt
# Optional: pip install llama-cpp-python==0.2.86
$env:PY_PORT = 8000
$env:MODEL_PATH = (Get-Content .env | % { if ($_ -like 'MODEL_PATH=*') { $_.Substring(11) } })
python python_runner/app.py

# 5) Start orchestrator (new terminal)
$env:ORCH_PORT = 3030
npm run start

# 6) Open UI
Start-Process http://127.0.0.1:3030/
```

## Structure

```
orchestrator/
  index.js                 # entrypoint
  lib/
    config.js              # env + paths
    tool-runner.js         # structured tool call execution
    memory-injector.js     # formats memory into system prompt
  routes/
    health.js
    chat.js
  plugins/
    index.js               # registry
    adapters/
      echo.js
      shell.js             # disabled by default
      file-search.js       # placeholder
  memory/
    sqlite.js              # better-sqlite3 + optional encryption
    schema.sql
python_runner/
  app.py                   # FastAPI runner (stub or llama.cpp)
  requirements.txt
  README.md
ui/public/
  index.html, app.js, styles.css
tests/
  orchestrator.health.test.js
```

## Memory encryption

- If `ENC_KEY` is set in `.env`, memory contents are encrypted with libsodium secretbox using a key derived from your passphrase.
- If libsodium or ENC_KEY is not present, memory falls back to plaintext or disables gracefully.

## Plugins

- Echo: returns arguments for testing
- Shell: disabled by default; enable at your own risk after reviewing `orchestrator/plugins/index.js`
- File-search: simple filename search under a root directory

## Tests

- Minimal smoke test for `/health` using Node's built-in test runner:

```powershell
npm test
```

## Notes

- Everything runs locally and listens on `127.0.0.1`.
- No external calls are made by default. Installing dependencies requires internet during setup.
- To fully offline-install, vendor wheels and npm packages in a local cache (future improvement).
