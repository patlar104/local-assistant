-- Reference schema; orchestrator ensures this at runtime
CREATE TABLE IF NOT EXISTS memories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL,
  type TEXT NOT NULL,
  content BLOB NOT NULL,
  createdAt INTEGER NOT NULL
);
