# LM Studio Integration Guide

## Overview

This project uses LM Studio as the primary inference backend. LM Studio provides:

- GPU-accelerated local inference
- OpenAI-compatible API
- Built-in web search capabilities
- Model hot-swapping without restart

## Configuration

### Basic Setup

```env
LM_STUDIO_URL=http://127.0.0.1:1234/v1
```

### Debug Mode

Enable detailed logging of LM Studio requests/responses:

```env
LM_STUDIO_DEBUG=true
```

Debug output includes:

- Request details (message count, max tokens, thread limit)
- Token usage (prompt, completion, total)
- Finish reason (stop, length, etc.)
- Web search results count (if enabled)

### Web Search

LM Studio has built-in web search capabilities. Enable with:

```env
LM_STUDIO_WEB_SEARCH=true
```

**How it works:**

- LM Studio automatically detects queries needing web search
- Fetches real-time information from the internet
- Integrates search results into model context
- Returns citations in `web_search_results` field

**Example with web search enabled:**

```
User: "What's the weather in Tokyo today?"
→ LM Studio searches web automatically
→ Returns current weather with sources
```

**Note:** Web search requires internet connection, which conflicts with the "offline-first" philosophy. Use sparingly for time-sensitive information.

## Performance Tuning

### Thread Limits

Control CPU thread usage:

```env
THREAD_LIMIT=2  # Reduce for stability on constrained systems
```

### Context Window

Limit token usage to prevent OOM:

```env
MAX_CONTEXT_TOKENS=2048    # Input limit
MAX_OUTPUT_TOKENS=512      # Generation limit
```

### GPU Configuration

Configure in LM Studio app:

1. Settings → Hardware
2. Set "GPU Layers" (higher = more VRAM usage, faster inference)
3. Monitor VRAM with: `.\scripts\check-gpu.ps1`

## Debugging

### Enable Debug Logging

```powershell
$env:LM_STUDIO_DEBUG = "true"
# Restart Python runner
```

### Check Token Usage

With debug enabled, you'll see:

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

### Monitor GPU Usage

```powershell
.\scripts\check-gpu.ps1
# or
nvidia-smi --loop=1  # Real-time monitoring
```

## API Compatibility

### Supported OpenAI Parameters

- `model` - Auto-detected from loaded models
- `messages` - Array of role/content objects
- `temperature` - Controls randomness (0.0-2.0)
- `max_tokens` - Generation limit
- `stream` - Not used (set to false)

### LM Studio Extensions

- `num_threads` - CPU thread limit (custom)
- `web_search` - Enable web search (custom)

### Response Format

```json
{
  "id": "chatcmpl-...",
  "model": "openai/gpt-oss-20b",
  "choices": [{
    "message": {
      "role": "assistant",
      "content": "Response text..."
    },
    "finish_reason": "stop"
  }],
  "usage": {
    "prompt_tokens": 145,
    "completion_tokens": 87,
    "total_tokens": 232
  },
  "web_search_results": [...]  // Optional, if web search used
}
```

## Troubleshooting

### "Cannot connect to LM Studio"

1. Verify LM Studio is running: http://127.0.0.1:1234
2. Check model is loaded (bottom-left indicator)
3. Test endpoint: `Invoke-RestMethod http://127.0.0.1:1234/v1/models`

### High VRAM Usage

- Reduce GPU layers in LM Studio settings
- Use smaller/quantized models
- Lower `MAX_CONTEXT_TOKENS`

### Slow Inference

- Increase GPU layers (if VRAM available)
- Reduce `THREAD_LIMIT` if CPU bottlenecked
- Check `nvidia-smi` for GPU utilization

### Web Search Not Working

1. Verify `LM_STUDIO_WEB_SEARCH=true` in `.env`
2. Check internet connection
3. Enable debug mode to see search results count
4. Some models may not support web search integration

## Model Recommendations

### For RTX 4060 (8GB VRAM)

- **Fast:** Phi-3-mini (3.8B, 4-bit) - ~2GB VRAM
- **Balanced:** Mistral-7B (4-bit) - ~4GB VRAM
- **Quality:** OpenAI GPT-OSS-20B (current) - ~6GB VRAM

### Quantization Guide

- **Q4_K_M**: Good quality, 4-bit (recommended)
- **Q5_K_M**: Better quality, 5-bit (slower)
- **Q8_0**: Near-original quality, 8-bit (largest)

## Best Practices

1. **Keep debug disabled in production** - Reduces log spam
2. **Start with web search disabled** - Test offline-first
3. **Monitor token usage** - Prevent context overflow
4. **Use appropriate thread limits** - Balance CPU/GPU load
5. **Hot-swap models** - LM Studio allows changing models without restart

## Integration Architecture

```
┌─────────────────┐
│  Orchestrator   │
│   (Node.js)     │
└────────┬────────┘
         │ HTTP
         ▼
┌─────────────────┐
│ Python Runner   │
│   (FastAPI)     │
└────────┬────────┘
         │ OpenAI API
         ▼
┌─────────────────┐
│   LM Studio     │
│ (Local Server)  │
└────────┬────────┘
         │
    ┌────┴────┐
    │         │
    ▼         ▼
  [GPU]    [Web Search]
```

## See Also

- Official docs: https://lmstudio.ai/docs
- Model hub: https://huggingface.co/models
- GPU monitoring: `.\scripts\check-gpu.ps1`
- Crash recovery: `.\scripts\test-crash-recovery.ps1`
