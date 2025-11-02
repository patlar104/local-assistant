import os
import sqlite3
import json
from datetime import datetime
from pathlib import Path
from typing import Optional, Dict, Any

CHECKPOINT_DIR = Path(os.getenv("DATA_DIR", "data")) / "checkpoints"
CHECKPOINT_DIR.mkdir(parents=True, exist_ok=True)
CHECKPOINT_DB = CHECKPOINT_DIR / "state.db"

def init_db():
    """Initialize checkpoint database."""
    conn = sqlite3.connect(str(CHECKPOINT_DB))
    conn.execute("""
        CREATE TABLE IF NOT EXISTS checkpoints (
            request_id TEXT PRIMARY KEY,
            prompt TEXT NOT NULL,
            partial_output TEXT,
            status TEXT NOT NULL,
            created_at REAL NOT NULL,
            updated_at REAL NOT NULL,
            metadata TEXT
        )
    """)
    conn.commit()
    conn.close()

def save_checkpoint(
    request_id: str,
    prompt: str,
    partial_output: str = "",
    status: str = "in_progress",
    metadata: Optional[Dict[str, Any]] = None
):
    """Save generation state to checkpoint."""
    conn = sqlite3.connect(str(CHECKPOINT_DB))
    now = datetime.now().timestamp()
    meta_json = json.dumps(metadata or {})
    
    conn.execute("""
        INSERT INTO checkpoints (request_id, prompt, partial_output, status, created_at, updated_at, metadata)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(request_id) DO UPDATE SET
            partial_output = excluded.partial_output,
            status = excluded.status,
            updated_at = excluded.updated_at
    """, (request_id, prompt, partial_output, status, now, now, meta_json))
    
    conn.commit()
    conn.close()

def mark_complete(request_id: str, final_output: str):
    """Mark checkpoint as complete."""
    conn = sqlite3.connect(str(CHECKPOINT_DB))
    now = datetime.now().timestamp()
    conn.execute("""
        UPDATE checkpoints
        SET partial_output = ?, status = 'completed', updated_at = ?
        WHERE request_id = ?
    """, (final_output, now, request_id))
    conn.commit()
    conn.close()

def get_checkpoint(request_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve checkpoint by request_id."""
    conn = sqlite3.connect(str(CHECKPOINT_DB))
    conn.row_factory = sqlite3.Row
    cursor = conn.execute("""
        SELECT * FROM checkpoints WHERE request_id = ?
    """, (request_id,))
    row = cursor.fetchone()
    conn.close()
    
    if row:
        return dict(row)
    return None

def list_incomplete() -> list:
    """List all incomplete checkpoints for recovery."""
    conn = sqlite3.connect(str(CHECKPOINT_DB))
    conn.row_factory = sqlite3.Row
    cursor = conn.execute("""
        SELECT * FROM checkpoints
        WHERE status = 'in_progress'
        ORDER BY created_at DESC
    """)
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def cleanup_old(days: int = 7):
    """Remove checkpoints older than N days."""
    conn = sqlite3.connect(str(CHECKPOINT_DB))
    cutoff = datetime.now().timestamp() - (days * 86400)
    conn.execute("DELETE FROM checkpoints WHERE updated_at < ?", (cutoff,))
    conn.commit()
    conn.close()

# Initialize on module load
init_db()
