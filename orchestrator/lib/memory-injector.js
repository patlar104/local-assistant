function formatMemorySnippet(items) {
  if (!items || items.length === 0) {
    return '';
  }
  const lines = items.map((m) => `- [${m.type}] ${m.content}`).join('\n');
  return `Relevant memory:\n${lines}\n`;
}

module.exports = { formatMemorySnippet };
