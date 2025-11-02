# Python Model Runner

FastAPI app exposing a minimal `/generate` endpoint that wraps a local model.

## Modes (in priority order)

1. **LM Studio** (recommended): If `LM_STUDIO_URL` is set, uses LM Studio's OpenAI-compatible endpoint
2. **llama.cpp**: If `MODEL_PATH` is set and llama-cpp-python is installed, uses local .gguf file
3. **Stub**: Echoes last user message (no network)

## Run (Windows)

```powershell
# Create and activate venv
py -3.11 -m venv .venv
. .\.venv\Scripts\Activate.ps1

# Install core dependencies
pip install -r python_runner/requirements.txt

# Optional: enable llama.cpp bindings
# pip install llama-cpp-python==0.2.86

# Start server
$env:PY_PORT = 8000

# Option A: Use LM Studio (start LM Studio first on port 1234)
$env:LM_STUDIO_URL = "http://127.0.0.1:1234/v1"

# Option B: Use llama.cpp with local .gguf file
# $env:MODEL_PATH = "C:\\models\\YourModel.gguf"

python python_runner/app.py
```

## LM Studio Setup

1. Download and install LM Studio from https://lmstudio.ai/
2. Load any model in LM Studio
3. Start the local server (default: http://127.0.0.1:1234)
4. Set `LM_STUDIO_URL=http://127.0.0.1:1234/v1` in your `.env`
5. Restart python_runner

Health check: http://127.0.0.1:8000/health
