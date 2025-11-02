const path = require('path');
const fs = require('fs');
try {
  require('dotenv').config({ path: path.resolve(process.cwd(), '.env') });
} catch {
  // dotenv not installed yet; continue with process.env
}

const ORCH_PORT = parseInt(process.env.ORCH_PORT || '3030', 10);
const PY_PORT = parseInt(process.env.PY_PORT || '8000', 10);
const MODEL_PATH = process.env.MODEL_PATH || '';
const ENC_KEY = process.env.ENC_KEY || '';

const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

module.exports = {
  ORCH_PORT,
  PY_PORT,
  MODEL_PATH,
  ENC_KEY,
  ROOT_DIR,
  DATA_DIR,
  PY_BASE_URL: `http://127.0.0.1:${PY_PORT}`,
};
