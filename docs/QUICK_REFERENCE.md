# Quick Reference: LM Studio Features

## 🔍 Debug Logging

### Enable Debug Mode

```powershell
# Option 1: Environment variable
$env:LM_STUDIO_DEBUG = "true"

# Option 2: Edit .env file
LM_STUDIO_DEBUG=true
```

### What You'll See

When debug is enabled, Python runner console shows:

```
[LM Studio] Request to openai/gpt-oss-20b:
  Messages: 1
  Max tokens: 512
  Threads: 2
  Web search: false
[LM Studio] Response:
  Prompt tokens: 12
  Completion tokens: 45
  Total tokens: 57
  Finish reason: stop
```

### Use Cases

- **Token monitoring:** Track context usage to optimize limits
- **Performance analysis:** See prompt vs completion token ratio
- **Debugging:** Verify thread limits and settings are applied
- **Billing estimation:** Count tokens for future API cost planning

---

## 🌐 Web Search (Built-in LM Studio Feature)

### Enable Web Search

```powershell
# Option 1: Environment variable
$env:LM_STUDIO_WEB_SEARCH = "true"

# Option 2: Edit .env file
LM_STUDIO_WEB_SEARCH=true
```

### How It Works

1. LM Studio detects queries needing real-time info
2. Automatically searches web and retrieves results
3. Integrates sources into model context
4. Returns answer with optional citations

### Examples That Benefit from Web Search

```
✅ "What's the weather in New York today?"
✅ "Latest news about AI developments"
✅ "Current price of Bitcoin"
✅ "Python 3.13 release date"
❌ "Explain how neural networks work"  (no need for search)
❌ "Write a poem about cats"  (creative task)
```

### Trade-offs

| Pros                    | Cons                                  |
| ----------------------- | ------------------------------------- |
| Real-time information   | Requires internet (not offline-first) |
| Automatic fact-checking | Adds latency (~2-5s)                  |
| Source citations        | Uses more tokens                      |
| Reduces hallucination   | May retrieve irrelevant results       |

### Best Practice

**Keep disabled by default**, enable per-request when needed:

```javascript
// Future enhancement: per-request web search toggle
POST /chat
{
  "messages": [...],
  "enableWebSearch": true  // Override global setting
}
```

---

## 📊 Token Usage Tracking

### Monitor Token Consumption

With `LM_STUDIO_DEBUG=true`, track:

- **Prompt tokens:** Your input (context + user message)
- **Completion tokens:** Model output (response)
- **Total tokens:** Sum of both

### Optimize Token Usage

**If prompt tokens are high:**

- Reduce `MAX_CONTEXT_TOKENS` in .env
- Clear memory/context more frequently
- Use shorter system prompts

**If completion tokens are high:**

- Lower `MAX_OUTPUT_TOKENS` in .env
- Use more specific prompts
- Add "be concise" to system message

**Example optimization:**

```
Before: 1200 prompt + 800 completion = 2000 tokens
After:  800 prompt + 400 completion = 1200 tokens (40% reduction)
```

---

## 🎯 Quick Commands

### Test Debug Logging

```powershell
$body = @{ messages = @(@{ role = "user"; content = "Hello" }) } | ConvertTo-Json -Depth 3
Invoke-RestMethod -Method POST -Uri "http://127.0.0.1:3030/chat" -ContentType "application/json" -Body $body
# Check Python runner console for debug output
```

### Test Web Search

```powershell
# 1. Enable web search
$env:LM_STUDIO_WEB_SEARCH = "true"

# 2. Restart Python runner
Get-Process python | Where-Object { $_.Path -like "*local-assistant*" } | Stop-Process -Force
# Start runner with web search enabled

# 3. Test with time-sensitive query
$body = @{ messages = @(@{ role = "user"; content = "What's today's date and top news?" }) } | ConvertTo-Json -Depth 3
Invoke-RestMethod -Method POST -Uri "http://127.0.0.1:3030/chat" -ContentType "application/json" -Body $body
```

### Check Current Settings

```powershell
# View environment configuration
Get-Content .env | Select-String "LM_STUDIO"

# Output:
# LM_STUDIO_URL=http://127.0.0.1:1234/v1
# LM_STUDIO_DEBUG=false
# LM_STUDIO_WEB_SEARCH=false
```

---

## 📁 Related Files

- Configuration: `.env` (runtime settings)
- Template: `.env.template` (defaults)
- Implementation: `python_runner/app.py` (call_lm_studio function)
- Documentation: `docs/LM_STUDIO.md` (full guide)

---

## 💡 Tips

1. **Use debug during development only** - Keeps logs clean in production
2. **Enable web search selectively** - Not all queries need real-time data
3. **Monitor token counts** - Stay within context window limits
4. **Check finish_reason** - "length" means output was truncated
5. **Review web_search_results** - See which sources were used (if debug enabled)

---

## 🔧 Troubleshooting

**Debug output not showing?**

- Verify `LM_STUDIO_DEBUG=true` in environment
- Check Python runner console (not orchestrator)
- Restart runner after changing .env

**Web search not working?**

- Ensure internet connection is active
- Verify `LM_STUDIO_WEB_SEARCH=true`
- Check LM Studio app supports web search (v0.2.20+)
- Some models may not support this feature

**Token counts seem wrong?**

- Token estimation varies by model tokenizer
- Debug shows actual tokens from LM Studio
- Use this data to tune `MAX_CONTEXT_TOKENS`
