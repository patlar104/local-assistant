const path = require('path');
const fs = require('fs');
const config = require('../lib/config');

let sodium = null;
let sodiumReady = Promise.resolve();
try {
  sodium = require('libsodium-wrappers');
  sodiumReady = sodium.ready;
} catch {
  console.warn('[memory] libsodium-wrappers not installed; encryption disabled');
}

let Database;
let db;
let available = true;
try {
  Database = require('better-sqlite3');
} catch {
  available = false;
  console.warn('[memory] better-sqlite3 not installed; memory disabled');
}

const DB_PATH = path.resolve(config.DATA_DIR, 'memory.db');

async function init() {
  if (!available) {
    return false;
  }
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.prepare(
    `CREATE TABLE IF NOT EXISTS memories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT NOT NULL,
    type TEXT NOT NULL,
    content BLOB NOT NULL,
    createdAt INTEGER NOT NULL
  )`
  ).run();
  return true;
}

function kdfKey(raw) {
  if (!sodium || !raw) {
    return null;
  }
  const keyBytes = sodium.crypto_generichash(32, Buffer.from(String(raw)));
  return Buffer.from(keyBytes);
}

function encIfNeeded(text) {
  if (!sodium || !config.ENC_KEY) {
    return { blob: Buffer.from(text, 'utf8'), meta: { enc: false } };
  }
  const key = kdfKey(config.ENC_KEY);
  const nonce = sodium.randombytes_buf(sodium.crypto_secretbox_NONCEBYTES);
  const ct = sodium.crypto_secretbox(Buffer.from(text, 'utf8'), nonce, key);
  const blob = Buffer.concat([Buffer.from(nonce), Buffer.from(ct)]);
  return { blob, meta: { enc: true } };
}

function decIfNeeded(blob) {
  if (!sodium || !config.ENC_KEY) {
    return Buffer.isBuffer(blob) ? blob.toString('utf8') : String(blob);
  }
  const key = kdfKey(config.ENC_KEY);
  const nonce = blob.subarray(0, sodium.crypto_secretbox_NONCEBYTES);
  const ct = blob.subarray(sodium.crypto_secretbox_NONCEBYTES);
  const msg = sodium.crypto_secretbox_open(ct, nonce, key);
  return Buffer.from(msg).toString('utf8');
}

async function put({ key = 'global', type = 'note', content = '' }) {
  if (!available) {
    throw new Error('memory_unavailable');
  }
  await sodiumReady;
  const { blob } = encIfNeeded(content);
  const now = Date.now();
  db.prepare('INSERT INTO memories (key, type, content, createdAt) VALUES (?, ?, ?, ?)').run(
    key,
    type,
    blob,
    now
  );
}

async function getRecent(key = 'global', limit = 5) {
  if (!available) {
    return [];
  }
  await sodiumReady;
  const rows = db
    .prepare(
      'SELECT key, type, content, createdAt FROM memories WHERE key = ? ORDER BY createdAt DESC LIMIT ?'
    )
    .all(key, limit);
  return rows.map((r) => ({
    key: r.key,
    type: r.type,
    content: decIfNeeded(r.content),
    createdAt: r.createdAt,
  }));
}

module.exports = { init, put, getRecent, available };
