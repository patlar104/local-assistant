import os
import uuid
from typing import List, Literal, Optional
from fastapi import FastAPI, Request, HTTPException
from pydantic import BaseModel
import httpx
import checkpoint
from telemetry import monitor

app = FastAPI(title="Local Model Runner", version="0.1.0")

# LM Studio integration (OpenAI-compatible endpoint)
LM_STUDIO_URL = os.environ.get("LM_STUDIO_URL", "")  # e.g. http://127.0.0.1:1234/v1
USE_LM_STUDIO = bool(LM_STUDIO_URL)

# Optional: try to import llama-cpp-python
USE_LLAMA = False
LLM = None
MODEL_PATH = os.environ.get("MODEL_PATH", "")

try:
    from llama_cpp import Llama  # type: ignore
    if MODEL_PATH and os.path.exists(MODEL_PATH):
        LLM = Llama(model_path=MODEL_PATH, n_ctx=2048)
        USE_LLAMA = True
except Exception:
    USE_LLAMA = False


class Message(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str

class GenerateRequest(BaseModel):
    messages: List[Message]

class GenerateResponse(BaseModel):
    text: str
    toolCalls: Optional[list] = None
    memoryWrites: Optional[list] = None


def format_prompt(messages: List[Message]) -> str:
    parts = []
    for m in messages:
        prefix = {
            "system": "[SYS]",
            "user": "[USER]",
            "assistant": "[ASSIST]",
        }.get(m.role, "[MSG]")
        parts.append(f"{prefix} {m.content}")
    parts.append("[ASSIST]")
    return "\n".join(parts)


async def call_lm_studio(messages: List[Message]) -> str:
    """Call LM Studio's OpenAI-compatible chat completions endpoint."""
    debug_enabled = os.environ.get("LM_STUDIO_DEBUG", "false").lower() == "true"
    
    async with httpx.AsyncClient(timeout=60.0) as client:
        # Get the loaded model ID from LM Studio
        models_resp = await client.get(f"{LM_STUDIO_URL}/models")
        models_resp.raise_for_status()
        models_data = models_resp.json()
        model_id = models_data["data"][0]["id"] if models_data.get("data") else "local-model"
        
        # Respect resource limits from environment
        max_output = int(os.environ.get("MAX_OUTPUT_TOKENS", "512"))
        thread_limit = int(os.environ.get("THREAD_LIMIT", "2"))
        web_search = os.environ.get("LM_STUDIO_WEB_SEARCH", "false").lower() == "true"
        
        payload = {
            "model": model_id,
            "messages": [{"role": m.role, "content": m.content} for m in messages],
            "temperature": 0.7,
            "max_tokens": max_output,
            "stream": False,
        }
        
        # Add thread limit if supported by LM Studio
        if thread_limit > 0:
            payload["num_threads"] = thread_limit
        
        # Enable web search if configured (LM Studio built-in feature)
        if web_search:
            payload["web_search"] = True
        
        if debug_enabled:
            print(f"[LM Studio] Request to {model_id}:")
            print(f"  Messages: {len(payload['messages'])}")
            print(f"  Max tokens: {max_output}")
            print(f"  Threads: {thread_limit}")
            print(f"  Web search: {web_search}")
        
        resp = await client.post(f"{LM_STUDIO_URL}/chat/completions", json=payload)
        resp.raise_for_status()
        data = resp.json()
        
        if debug_enabled:
            usage = data.get("usage", {})
            print(f"[LM Studio] Response:")
            print(f"  Prompt tokens: {usage.get('prompt_tokens', 'N/A')}")
            print(f"  Completion tokens: {usage.get('completion_tokens', 'N/A')}")
            print(f"  Total tokens: {usage.get('total_tokens', 'N/A')}")
            print(f"  Finish reason: {data['choices'][0].get('finish_reason', 'N/A')}")
            if "web_search_results" in data:
                print(f"  Web search results: {len(data['web_search_results'])} sources")
        
        return data["choices"][0]["message"]["content"]


@app.get("/health")
async def health():
    return {"status": "ok"}

@app.get("/health/beat")
async def health_beat():
    """Extended health check with resource telemetry."""
    health_data = monitor.check_health()
    return health_data

@app.get("/checkpoints/incomplete")
async def list_incomplete_checkpoints():
    """List incomplete requests for recovery."""
    incomplete = checkpoint.list_incomplete()
    return incomplete


@app.post("/generate", response_model=GenerateResponse)
async def generate(req: GenerateRequest):
    # Check system health before accepting request
    health = monitor.check_health()
    if health["status"] == "warning":
        for warning in health["warnings"]:
            if "RAM critical" in warning or "CPU critical" in warning:
                raise HTTPException(status_code=503, detail=f"System overloaded: {warning}")
    
    request_id = str(uuid.uuid4())
    
    messages_list = [msg.dict() for msg in req.messages]
    prompt_summary = messages_list[-1]["content"][:100] if messages_list else "(empty)"
    
    # Save initial checkpoint
    checkpoint.save_checkpoint(
        request_id=request_id,
        prompt=prompt_summary,
        status="in_progress",
        metadata={"message_count": len(messages_list)}
    )
    
    try:
        # Reconstruct Message objects for processing
        processed_messages = [Message(**msg) for msg in messages_list]
        
        if USE_LM_STUDIO:
            # Use LM Studio's OpenAI-compatible endpoint
            try:
                text = await call_lm_studio(processed_messages)
            except Exception as e:
                text = f"(LM Studio error: {str(e)})"
        elif USE_LLAMA and LLM is not None:
            # Use llama.cpp
            prompt = format_prompt(processed_messages)
            out = LLM(prompt, max_tokens=128, stop=["[USER]", "[SYS]", "[ASSIST]"], echo=False)
            text = out["choices"][0]["text"]
        else:
            # Fallback stub: echo the last user message with a friendly confirmation.
            last_user = next((m.content for m in reversed(processed_messages) if m.role == "user"), "")
            text = f"(stub) You said: {last_user}"
        
        # Mark checkpoint complete
        checkpoint.mark_complete(request_id, text)
        return GenerateResponse(text=text)
        
    except Exception as e:
        # Save partial state on crash
        checkpoint.save_checkpoint(
            request_id=request_id,
            prompt=prompt_summary,
            partial_output=f"ERROR: {str(e)}",
            status="failed"
        )
        raise

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PY_PORT", "8000"))
    uvicorn.run("app:app", host="127.0.0.1", port=port, reload=False)
