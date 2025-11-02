const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const LOG_DIR = path.resolve(process.cwd(), 'data', 'logs');
const RESTART_LOG = path.join(LOG_DIR, 'restarts.jsonl');

class Watchdog {
  constructor(config) {
    this.pyBaseUrl = config.PY_BASE_URL;
    this.checkIntervalMs = 5000; // Poll every 5s
    this.timeoutMs = 30000; // Declare dead after 30s silence
    this.lastHeartbeat = Date.now();
    this.isMonitoring = false;
    this.restartAttempts = 0;
    this.maxRestarts = 5;
  }

  start() {
    if (this.isMonitoring) {
      return;
    }
    this.isMonitoring = true;
    console.log('[watchdog] Started monitoring Python runner');
    this.monitor();
  }

  stop() {
    this.isMonitoring = false;
    console.log('[watchdog] Stopped monitoring');
  }

  async monitor() {
    while (this.isMonitoring) {
      await new Promise((resolve) => setTimeout(resolve, this.checkIntervalMs));

      try {
        const resp = await axios.get(`${this.pyBaseUrl}/health/beat`, { timeout: 3000 });
        this.lastHeartbeat = Date.now();

        // Check for resource warnings
        if (resp.data.status === 'warning') {
          console.warn('[watchdog] Python runner warning:', resp.data.warnings);
        }

        this.restartAttempts = 0; // Reset on successful heartbeat
      } catch (err) {
        const silenceDuration = Date.now() - this.lastHeartbeat;

        if (silenceDuration > this.timeoutMs) {
          console.error(`[watchdog] Python runner unresponsive for ${silenceDuration}ms`);
          await this.handleFailure(err);
        }
      }
    }
  }

  async handleFailure(err) {
    if (this.restartAttempts >= this.maxRestarts) {
      console.error('[watchdog] Max restart attempts reached. Manual intervention required.');
      this.logRestart('max_attempts_exceeded', err.message);
      return;
    }

    this.restartAttempts++;
    console.log(`[watchdog] Attempting restart ${this.restartAttempts}/${this.maxRestarts}...`);
    this.logRestart('auto_restart', err.message);

    try {
      await this.restartPythonRunner();
      this.lastHeartbeat = Date.now(); // Reset timer after restart
      console.log('[watchdog] Restart initiated successfully');
    } catch (restartErr) {
      console.error('[watchdog] Restart failed:', restartErr.message);
    }
  }

  async restartPythonRunner() {
    const scriptPath = path.resolve(process.cwd(), 'scripts', 'restart-runner.ps1');

    return new Promise((resolve, reject) => {
      const proc = spawn('powershell.exe', ['-File', scriptPath], {
        cwd: process.cwd(),
        stdio: 'inherit',
      });

      proc.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Restart script exited with code ${code}`));
        }
      });

      proc.on('error', reject);
    });
  }

  logRestart(reason, error) {
    const entry = {
      timestamp: new Date().toISOString(),
      reason,
      error,
      restartAttempts: this.restartAttempts,
    };

    try {
      fs.appendFileSync(RESTART_LOG, JSON.stringify(entry) + '\n', 'utf8');
    } catch (err) {
      console.error('[watchdog] Failed to log restart:', err.message);
    }
  }
}

module.exports = Watchdog;
