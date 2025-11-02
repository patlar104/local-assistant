const { spawn } = require('child_process');

async function run(args) {
  // Safety: disabled by default. The plugin loader enforces enabled flag.
  const { cmd = '', timeoutMs = 5000 } = args || {};
  if (!cmd || typeof cmd !== 'string') {
    throw new Error('invalid_command');
  }
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.COMSPEC || 'powershell.exe', ['/c', cmd], { shell: false });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('timeout'));
    }, timeoutMs);

    child.stdout.on('data', (d) => (out += d.toString()));
    child.stderr.on('data', (d) => (err += d.toString()));
    child.on('error', reject);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout: out.trim(), stderr: err.trim() });
    });
  });
}

module.exports = { name: 'shell', run };
