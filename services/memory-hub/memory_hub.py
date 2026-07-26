#!/usr/bin/env python3
import argparse
import hashlib
import json
import os
import re
import sqlite3
import threading
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

VALID_SCOPES = {"shared", "astrbot-private", "desktop-task", "desktop-rp"}
READER_SCOPES = {
    "astrbot-private": {"shared", "astrbot-private"},
    "astrbot-group": {"shared"},
    "desktop-task": {"shared", "desktop-task"},
    "desktop-rp": {"shared", "desktop-rp"},
}


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def clean_text(value, limit=4000):
    return re.sub(r"\s+", " ", str(value or "")).strip()[:limit]


def allowed_scopes(reader):
    try:
        return set(READER_SCOPES[reader])
    except KeyError as exc:
        raise ValueError("invalid reader") from exc


def memory_id(subject_id, persona_id, scope, content):
    payload = "\0".join((subject_id, persona_id, scope, content.casefold()))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:24]


def search_terms(query):
    terms = set()
    for chunk in re.findall(r"[\u3400-\u9fff]+|[a-z0-9]+", clean_text(query, 500).casefold()):
        if not re.search(r"[\u3400-\u9fff]", chunk):
            terms.add(chunk)
            continue
        if len(chunk) <= 4:
            terms.add(chunk)
        for size in range(2, min(4, len(chunk)) + 1):
            for index in range(len(chunk) - size + 1):
                terms.add(chunk[index:index + size])
    return sorted(terms, key=lambda item: (-len(item), item))[:64]


class MemoryStore:
    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(self.path, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.lock = threading.RLock()
        self.db.executescript("""
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS memories (
            id TEXT PRIMARY KEY,
            subject_id TEXT NOT NULL,
            persona_id TEXT NOT NULL,
            scope TEXT NOT NULL,
            source TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'fact',
            content TEXT NOT NULL,
            confidence REAL NOT NULL DEFAULT 1,
            sensitivity TEXT NOT NULL DEFAULT 'low',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_memories_lookup
          ON memories(subject_id, persona_id, scope, updated_at DESC);
        """)
        self.db.commit()

    def close(self):
        self.db.close()

    def upsert(self, *, subject_id, persona_id, scope, source, content,
               category="fact", confidence=1.0, sensitivity="low"):
        subject_id = clean_text(subject_id, 96)
        persona_id = clean_text(persona_id, 96)
        source = clean_text(source, 96)
        content = clean_text(content)
        category = clean_text(category, 48) or "fact"
        sensitivity = clean_text(sensitivity, 24) or "low"
        if scope not in VALID_SCOPES:
            raise ValueError("invalid scope")
        if not subject_id or not persona_id or not source or not content:
            raise ValueError("missing required memory field")
        confidence = max(0.0, min(1.0, float(confidence)))
        item_id = memory_id(subject_id, persona_id, scope, content)
        now = utc_now()
        with self.lock:
            self.db.execute("""
            INSERT INTO memories(id,subject_id,persona_id,scope,source,category,content,confidence,sensitivity,created_at,updated_at)
            VALUES(?,?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET
              source=excluded.source,
              category=excluded.category,
              confidence=MAX(memories.confidence, excluded.confidence),
              sensitivity=excluded.sensitivity,
              updated_at=excluded.updated_at
            """, (item_id, subject_id, persona_id, scope, source, category, content,
                  confidence, sensitivity, now, now))
            self.db.commit()
            return self.get(item_id)

    def get(self, item_id):
        row = self.db.execute("SELECT * FROM memories WHERE id=?", (item_id,)).fetchone()
        return dict(row) if row else None

    def search(self, *, subject_id, persona_id, reader, query="", limit=12):
        scopes = sorted(allowed_scopes(reader))
        subject_id = clean_text(subject_id, 96)
        persona_id = clean_text(persona_id, 96)
        query = clean_text(query, 500)
        limit = max(1, min(50, int(limit)))
        marks = ",".join("?" for _ in scopes)
        params = [subject_id, persona_id, *scopes]
        sql = f"SELECT * FROM memories WHERE subject_id=? AND persona_id=? AND scope IN ({marks})"
        if query:
            terms = search_terms(query)
            if terms:
                sql += " AND (" + " OR ".join("LOWER(content) LIKE ?" for _ in terms) + ")"
                params.extend([f"%{term}%" for term in terms])
        sql += " ORDER BY confidence DESC, updated_at DESC LIMIT ?"
        params.append(limit)
        with self.lock:
            return [dict(row) for row in self.db.execute(sql, params)]

    def promote(self, item_id, actor="user"):
        with self.lock:
            item = self.get(item_id)
            if not item:
                raise KeyError("memory not found")
            return self.upsert(
                subject_id=item["subject_id"], persona_id=item["persona_id"],
                scope="shared", source=f"promoted:{clean_text(actor, 48) or 'user'}",
                content=item["content"], category=item["category"],
                confidence=item["confidence"], sensitivity=item["sensitivity"])

    def delete(self, item_id):
        with self.lock:
            cursor = self.db.execute("DELETE FROM memories WHERE id=?", (item_id,))
            self.db.commit()
            return cursor.rowcount > 0


class MemoryHubHandler(BaseHTTPRequestHandler):
    server_version = "MemoryHub/1.0"

    def log_message(self, fmt, *args):
        return

    def _json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _authorized(self):
        expected = self.server.auth_token
        return bool(expected) and self.headers.get("Authorization", "") == f"Bearer {expected}"

    def _body(self):
        size = int(self.headers.get("Content-Length", "0"))
        if size <= 0 or size > 65536:
            raise ValueError("invalid body size")
        return json.loads(self.rfile.read(size).decode("utf-8"))

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/health":
            return self._json(200, {"ok": True, "service": "companion-memory-hub", "version": 1})
        if not self._authorized():
            return self._json(401, {"ok": False, "error": "unauthorized"})
        if path == "/v1/memory/scopes":
            return self._json(200, {"ok": True, "readers": {k: sorted(v) for k, v in READER_SCOPES.items()}})
        return self._json(404, {"ok": False, "error": "not_found"})

    def do_POST(self):
        if not self._authorized():
            return self._json(401, {"ok": False, "error": "unauthorized"})
        path = urlparse(self.path).path
        try:
            data = self._body()
            if path == "/v1/memory/search":
                items = self.server.store.search(**data)
                return self._json(200, {"ok": True, "memories": items})
            if path == "/v1/memory/upsert":
                item = self.server.store.upsert(**data)
                return self._json(200, {"ok": True, "memory": item})
            if path == "/v1/memory/promote":
                item = self.server.store.promote(data.get("id", ""), data.get("actor", "user"))
                return self._json(200, {"ok": True, "memory": item})
            if path == "/v1/memory/delete":
                return self._json(200, {"ok": True, "deleted": self.server.store.delete(data.get("id", ""))})
            return self._json(404, {"ok": False, "error": "not_found"})
        except (ValueError, TypeError, json.JSONDecodeError) as exc:
            return self._json(400, {"ok": False, "error": str(exc)})
        except KeyError as exc:
            return self._json(404, {"ok": False, "error": str(exc)})
        except Exception:
            return self._json(500, {"ok": False, "error": "internal_error"})


def run_server(host, port, db_path, token_file):
    token = Path(token_file).read_text("utf-8").strip()
    if len(token) < 32:
        raise RuntimeError("auth token is missing or too short")
    server = ThreadingHTTPServer((host, port), MemoryHubHandler)
    server.auth_token = token
    server.store = MemoryStore(db_path)
    try:
        server.serve_forever()
    finally:
        server.store.close()
        server.server_close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default=os.environ.get("MEMORY_HUB_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("MEMORY_HUB_PORT", "9092")))
    parser.add_argument("--db", default=os.environ.get("MEMORY_HUB_DB", "memory.db"))
    parser.add_argument("--token-file", default=os.environ.get("MEMORY_HUB_TOKEN_FILE", "token"))
    args = parser.parse_args()
    run_server(args.host, args.port, args.db, args.token_file)


if __name__ == "__main__":
    main()
