const { Router } = require('express');
const { formatMemorySnippet } = require('../lib/memory-injector');
const toolRunner = require('../lib/tool-runner');
const { RequestQueue } = require('../lib/request-queue');

const MAX_CONCURRENT = parseInt(process.env.MAX_CONCURRENT_REQUESTS || '3', 10);
const MAX_CONTEXT_TOKENS = parseInt(process.env.MAX_CONTEXT_TOKENS || '2048', 10);

module.exports = function createChatRouter({ axios, config, memory, plugins }) {
  const router = Router();
  const requestQueue = new RequestQueue(MAX_CONCURRENT);

  router.get('/stats', (req, res) => {
    res.json({ queue: requestQueue.getStats() });
  });

  router.post('/', async (req, res) => {
    return requestQueue.run(async () => {
      try {
        const { messages, enableMemory = true } = req.body || {};
        if (!Array.isArray(messages) || messages.length === 0) {
          return res.status(400).json({ error: 'messages array required' });
        }

        // Rough token estimate: 4 chars ≈ 1 token
        const totalChars = messages.reduce((sum, m) => sum + (m.content?.length || 0), 0);
        const estimatedTokens = Math.ceil(totalChars / 4);

        if (estimatedTokens > MAX_CONTEXT_TOKENS) {
          return res.status(413).json({
            error: 'context_too_long',
            estimated_tokens: estimatedTokens,
            max_tokens: MAX_CONTEXT_TOKENS,
            hint: 'Reduce message history or shorten prompts',
          });
        }

        let injectedMessages = [...messages];

        if (enableMemory && memory?.available !== false) {
          try {
            const memItems = await memory.getRecent('global', 5);
            const memoryText = formatMemorySnippet(memItems);
            if (memoryText) {
              injectedMessages = [{ role: 'system', content: memoryText }, ...injectedMessages];
            }
          } catch {
            // continue without memory
          }
        }

        // Send to python runner
        const pyRes = await axios.post(
          `${config.PY_BASE_URL}/generate`,
          {
            messages: injectedMessages,
          },
          { timeout: 60_000 }
        );

        const data = pyRes.data || {};
        const text = data.text || '';
        const toolCalls = Array.isArray(data.toolCalls) ? data.toolCalls : [];

        let toolResults = [];
        if (toolCalls.length > 0) {
          toolResults = await toolRunner.run(toolCalls, plugins);
        }

        // persist assistant message as memory if flagged by python (optional)
        if (enableMemory && data.memoryWrites && Array.isArray(data.memoryWrites)) {
          for (const m of data.memoryWrites) {
            try {
              await memory.put({
                key: m.key || 'global',
                type: m.type || 'note',
                content: m.content || '',
              });
            } catch {}
          }
        }

        res.json({ message: text, toolCalls, toolResults });
      } catch (err) {
        if (err.code === 'ECONNREFUSED' || (err.response && err.response.status === 404)) {
          return res
            .status(502)
            .json({
              error: 'python runner unavailable',
              hint: `Start python runner at ${config.PY_BASE_URL}`,
            });
        }
        console.error('[chat] error:', err);
        res.status(500).json({ error: 'internal_error' });
      }
    });
  });

  return router;
};
