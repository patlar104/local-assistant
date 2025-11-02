# Model Configuration Guide

## Overview

This project supports multiple inference backends with different trade-offs:

| Backend | Ease of Use | Performance | GPU Control | Overhead |
|---------|-------------|-------------|-------------|----------|
| **LM Studio** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | GUI-based | Medium |
| **llama.cpp** | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ | Code-level | Low |
| **Stub Mode** | ⭐⭐⭐⭐⭐ | N/A | N/A | Minimal |

**Choose LM Studio** for ease of use, hot-swapping models, and built-in web search.  
**Choose llama.cpp** for maximum control, lower overhead, and direct GPU layer management.  
**Use Stub Mode** for testing the orchestrator without model dependencies.

---

## LM Studio Configuration

See the dedicated [LM_STUDIO.md](./LM_STUDIO.md) guide for comprehensive LM Studio setup, debugging, and performance tuning.

**Quick Reference:**
```env
LM_STUDIO_URL=http://127.0.0.1:1234/v1
LM_STUDIO_DEBUG=true              # Enable verbose logging
LM_STUDIO_WEB_SEARCH=false        # Keep offline-first
MAX_OUTPUT_TOKENS=512
THREAD_LIMIT=2
```

---

## llama.cpp Configuration

### Installation

```powershell
# Activate virtual environment
. .\.venv\Scripts\Activate.ps1

# Install with CUDA support (NVIDIA GPUs)
pip install llama-cpp-python==0.2.86 --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cu121

# Or install CPU-only version
pip install llama-cpp-python==0.2.86
```

### Basic Setup

```env
# Set path to your .gguf model file
MODEL_PATH=C:\models\mistral-7b-instruct-v0.2.Q4_K_M.gguf

# DO NOT set LM_STUDIO_URL - llama.cpp is used when MODEL_PATH exists and LM_STUDIO_URL is unset
```

### Performance Parameters

The `python_runner/app.py` initializes llama.cpp with these key parameters:

```python
from llama_cpp import Llama

LLM = Llama(
    model_path=MODEL_PATH,
    n_ctx=2048,           # Context window size
    n_gpu_layers=35,      # GPU offload (add this!)
    n_threads=4,          # CPU threads
    n_batch=512,          # Batch size for prompt processing
    verbose=False         # Set True for debug output
)
```

#### `n_ctx` - Context Window

Controls maximum prompt + completion tokens:

- **2048** (default) - Good for most tasks, ~1-2GB VRAM per layer
- **4096** - Longer conversations, ~2-4GB VRAM per layer
- **8192** - Very long context, requires high-end GPU

**Trade-off:** Larger context = more VRAM + slower inference

#### `n_gpu_layers` - GPU Offloading

**Most important parameter for performance.** Each layer offloaded to GPU dramatically speeds up inference.

| GPU | VRAM | Recommended Layers (7B model) |
|-----|------|------------------------------|
| RTX 4060 | 8GB | 30-35 (full offload) |
| RTX 3060 | 12GB | 40 (full offload + context) |
| RTX 4090 | 24GB | 40 (full offload, large context) |
| CPU Only | N/A | 0 (CPU inference) |

**How to determine optimal value:**

1. Start with `n_gpu_layers=0` (CPU only)
2. Monitor VRAM with `.\scripts\check-gpu.ps1` or `nvidia-smi`
3. Increment by 5-10 layers until VRAM is ~80% full
4. Leave 1-2GB VRAM headroom for stability

**Example for RTX 4060 (8GB):**
```python
n_gpu_layers=35,  # Uses ~6GB, leaves 2GB headroom
```

#### `n_threads` - CPU Threads

Only affects layers NOT offloaded to GPU:

- **4-8** threads: Good for partial GPU offload
- **2-4** threads: Use when fully GPU offloaded (CPU barely used)
- **8-16** threads: CPU-only inference (n_gpu_layers=0)

**Trade-off:** More threads = faster CPU inference but higher CPU usage

#### `n_batch` - Batch Size

Controls prompt processing speed:

- **512** (default) - Good balance
- **1024** - Faster prompt processing, more VRAM
- **256** - Use on memory-constrained systems

### Adding GPU Offload to app.py

**Current code** (`python_runner/app.py` line ~25):

```python
if MODEL_PATH and os.path.exists(MODEL_PATH):
    LLM = Llama(model_path=MODEL_PATH, n_ctx=2048)
    USE_LLAMA = True
```

**Recommended change:**

```python
if MODEL_PATH and os.path.exists(MODEL_PATH):
    # Read GPU layers from environment (default to 0 for safety)
    n_gpu = int(os.environ.get("GPU_LAYERS", "0"))
    n_ctx = int(os.environ.get("CONTEXT_WINDOW", "2048"))
    n_threads = int(os.environ.get("CPU_THREADS", "4"))
    
    LLM = Llama(
        model_path=MODEL_PATH,
        n_ctx=n_ctx,
        n_gpu_layers=n_gpu,
        n_threads=n_threads,
        n_batch=512,
        verbose=os.environ.get("LLAMA_VERBOSE", "false").lower() == "true"
    )
    USE_LLAMA = True
```

**Then in `.env`:**

```env
MODEL_PATH=C:\models\mistral-7b-instruct-v0.2.Q4_K_M.gguf
GPU_LAYERS=35            # Full offload for RTX 4060
CONTEXT_WINDOW=2048      # Standard context
CPU_THREADS=4            # Minimal CPU work needed
LLAMA_VERBOSE=false      # Set true for debugging
```

### Model Selection

**Recommended models for offline use:**

| Model | Size | VRAM (Q4) | Use Case |
|-------|------|-----------|----------|
| Phi-3-mini | 3.8B | ~2GB | Fast responses, coding |
| Mistral-7B-Instruct | 7B | ~4GB | Balanced quality/speed |
| Llama-3.1-8B-Instruct | 8B | ~5GB | High quality, reasoning |
| Mixtral-8x7B | 47B | ~24GB | Best quality (needs high-end GPU) |

**Quantization recommendations:**

- **Q4_K_M**: Best balance (4-bit), recommended
- **Q5_K_M**: Better quality (5-bit), +20% VRAM
- **Q8_0**: Near-original quality (8-bit), +100% VRAM

**Where to download:**

- Hugging Face: https://huggingface.co/models?library=gguf
- TheBloke's quantized models: https://huggingface.co/TheBloke

---

## Stub Mode (Testing)

When neither LM Studio nor llama.cpp is configured, the Python runner operates in stub mode:

```python
# In python_runner/app.py
USE_LM_STUDIO = False
USE_LLAMA = False

# Response echoes last user message
text = f"(stub) You said: {last_user}"
```

**Use for:**
- Testing orchestrator routing
- Debugging tool calls
- Validating memory injection
- CI/CD without model dependencies

---

## Performance Tuning Workflow

### 1. Establish Baseline

```powershell
# Start with minimal GPU offload
$env:GPU_LAYERS = 0
$env:CONTEXT_WINDOW = 2048
python python_runner/app.py
```

### 2. Monitor Resources

```powershell
# In separate terminal
.\scripts\check-gpu.ps1

# Or continuous monitoring
nvidia-smi --query-gpu=utilization.gpu,utilization.memory,memory.used,memory.free --format=csv --loop=1
```

### 3. Optimize GPU Offload

```powershell
# Increase GPU layers until VRAM ~80% used
$env:GPU_LAYERS = 10   # Test
$env:GPU_LAYERS = 20   # Test
$env:GPU_LAYERS = 35   # Sweet spot for 8GB GPU
```

### 4. Tune Context Window

```powershell
# Increase if you need longer conversations
$env:CONTEXT_WINDOW = 4096

# Check VRAM impact
.\scripts\check-gpu.ps1
```

### 5. Verify Performance

Test with actual prompts and monitor:
- **Inference speed** (tokens/second in llama.cpp output)
- **VRAM stability** (should not hit 100%)
- **Response quality** (ensure no truncation)

---

## Troubleshooting

### "CUDA out of memory"

1. Reduce `GPU_LAYERS` by 5-10
2. Lower `CONTEXT_WINDOW` to 1024 or 2048
3. Use smaller quantized model (Q4 instead of Q5)

### Slow inference despite GPU

1. Verify GPU layers are actually offloaded: set `LLAMA_VERBOSE=true`
2. Check GPU utilization with `nvidia-smi`
3. Ensure CUDA version matches llama-cpp-python build

### CPU at 100% with GPU offload

1. Reduce `CPU_THREADS` to 2-4
2. Verify GPU layers are loading (check verbose output)
3. May indicate partial GPU offload only

### Model loading fails

1. Verify `.gguf` file path is correct
2. Check model is compatible with llama-cpp-python version
3. Try setting `LLAMA_VERBOSE=true` to see detailed error

---

## Environment Variable Reference

### Orchestrator (Node.js)

```env
ORCH_PORT=3030
MAX_CONCURRENT_REQUESTS=3
MAX_CONTEXT_TOKENS=2048
```

### Python Runner - LM Studio

```env
LM_STUDIO_URL=http://127.0.0.1:1234/v1
LM_STUDIO_DEBUG=false
LM_STUDIO_WEB_SEARCH=false
MAX_OUTPUT_TOKENS=512
THREAD_LIMIT=2
```

### Python Runner - llama.cpp

```env
MODEL_PATH=C:\path\to\model.gguf
GPU_LAYERS=35
CONTEXT_WINDOW=2048
CPU_THREADS=4
LLAMA_VERBOSE=false
```

### Memory & Security

```env
ENC_KEY=your-encryption-passphrase
DATA_DIR=./data  # Managed by config.js, rarely needs override
```

---

## See Also

- [LM Studio Guide](./LM_STUDIO.md) - Comprehensive LM Studio documentation
- [Debugging Guide](./DEBUGGING.md) - Troubleshooting inference issues
- [Deployment Guide](./DEPLOYMENT.md) - Production configuration
- GPU monitoring: `.\scripts\check-gpu.ps1`
- llama.cpp docs: https://github.com/ggerganov/llama.cpp
