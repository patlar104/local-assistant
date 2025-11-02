const chat = document.getElementById('chat');
const form = document.getElementById('form');
const input = document.getElementById('input');
const mem = document.getElementById('mem');

function add(role, text) {
  const div = document.createElement('div');
  div.className = `msg ${role}`;
  div.textContent = `${role}: ${text}`;
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) {
    return;
  }
  add('user', text);
  input.value = '';
  try {
    const res = await fetch('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'user', content: text }],
        enableMemory: mem.checked,
      }),
    });
    const data = await res.json();
    add('assistant', data.message || '(no response)');
  } catch {
    add('assistant', 'Error talking to orchestrator');
  }
});
