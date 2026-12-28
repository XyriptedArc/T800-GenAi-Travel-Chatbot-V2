"""
Neon Serverless Postgres persistence layer for the T-800 Personal Travel Chatbot on Vercel.
Handles user authentication (PBKDF2-HMAC-SHA256), first-time Puter.js onboarding gate,
theme preference, saved GenAI conversations (auto-resuming latest chat), and account deletion.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Dict, Iterator, List, Optional, Tuple

import psycopg
from psycopg.errors import UniqueViolation
from psycopg.rows import dict_row

PBKDF2_ITERATIONS = 160_000

_INIT_LOCK = threading.Lock()
_DB_INITIALIZED = False


def _utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def _get_database_url() -> str:
    url = (
        os.environ.get("DATABASE_URL")
        or os.environ.get("POSTGRES_URL")
        or os.environ.get("DATABASE_URL_UNPOOLED")
        or ""
    ).strip()
    if not url:
        raise RuntimeError(
            "DATABASE_URL is not set. Connect Neon Postgres in Vercel Storage or pull .env.local."
        )
    return url


def _raw_connect() -> psycopg.Connection[Dict[str, Any]]:
    # prepare_threshold=None ensures full compatibility with Neon's PgBouncer (-pooler) endpoint
    return psycopg.connect(
        _get_database_url(),
        row_factory=dict_row,
        connect_timeout=10,
        prepare_threshold=None,
    )


def init_db() -> None:
    """Lazily create all required tables and indexes once per warm instance."""
    global _DB_INITIALIZED
    if _DB_INITIALIZED:
        return
    with _INIT_LOCK:
        if _DB_INITIALIZED:
            return
        ddl_statements = [
            """
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                username TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                salt TEXT NOT NULL,
                puter_linked BOOLEAN NOT NULL DEFAULT FALSE,
                puter_username TEXT NOT NULL DEFAULT '',
                theme TEXT NOT NULL DEFAULT 'dark',
                last_conversation_id INTEGER,
                created_at TEXT NOT NULL
            )
            """,
            """
            CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower
                ON users (LOWER(username))
            """,
            """
            CREATE TABLE IF NOT EXISTS conversations (
                id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """,
            """
            CREATE INDEX IF NOT EXISTS idx_conversations_user
                ON conversations(user_id, updated_at DESC)
            """,
            """
            CREATE TABLE IF NOT EXISTS messages (
                id SERIAL PRIMARY KEY,
                conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
                role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
                content TEXT NOT NULL,
                model TEXT NOT NULL DEFAULT '',
                intent TEXT NOT NULL DEFAULT '',
                confidence DOUBLE PRECISION NOT NULL DEFAULT 0.0,
                attachments_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL
            )
            """,
            """
            CREATE INDEX IF NOT EXISTS idx_messages_conv
                ON messages(conversation_id, id ASC)
            """,
        ]
        conn = _raw_connect()
        try:
            with conn.cursor() as cur:
                for stmt in ddl_statements:
                    cur.execute(stmt)
            conn.commit()
            _DB_INITIALIZED = True
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


@contextmanager
def _connect() -> Iterator[psycopg.Connection[Dict[str, Any]]]:
    init_db()
    conn = _raw_connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _hash_password(password: str, salt: str) -> str:
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        PBKDF2_ITERATIONS,
    )
    return dk.hex()


def _row_to_user(row: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if row is None:
        return None
    return {
        "id": int(row["id"]),
        "username": str(row["username"]),
        "puter_linked": bool(row["puter_linked"]),
        "puter_username": str(row.get("puter_username") or ""),
        "theme": str(row.get("theme") or "dark"),
        "last_conversation_id": row.get("last_conversation_id"),
        "created_at": str(row["created_at"]),
    }


def register_user(
    username: str, password: str, theme: str = "dark"
) -> Tuple[bool, str, Optional[Dict[str, Any]]]:
    """Register a new user. Newly registered users start with puter_linked=False."""
    clean_user = (username or "").strip()
    if len(clean_user) < 3 or len(clean_user) > 32:
        return False, "Username must be between 3 and 32 characters.", None
    if not all(ch.isalnum() or ch in "_-." for ch in clean_user):
        return False, "Username may only contain letters, numbers, '_', '-', or '.'.", None
    if len(password or "") < 6:
        return False, "Password must be at least 6 characters long.", None

    safe_theme = "light" if theme == "light" else "dark"
    salt = secrets.token_hex(16)
    pw_hash = _hash_password(password, salt)
    now = _utc_now()

    try:
        with _connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO users (username, password_hash, salt, puter_linked, theme, created_at)
                    VALUES (%s, %s, %s, FALSE, %s, %s)
                    RETURNING *
                    """,
                    (clean_user, pw_hash, salt, safe_theme, now),
                )
                row = cur.fetchone()
    except UniqueViolation:
        return False, "That username is already registered. Please log in or pick another.", None

    return (
        True,
        "Account registered! Please sign in to your Puter.js account to unlock the Travel Chatbot.",
        _row_to_user(row),
    )


def authenticate_user(username: str, password: str) -> Tuple[bool, str, Optional[Dict[str, Any]]]:
    """Verify username and password."""
    clean_user = (username or "").strip()
    if not clean_user or not password:
        return False, "Please enter both username and password.", None

    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT * FROM users WHERE LOWER(username) = LOWER(%s) LIMIT 1",
                (clean_user,),
            )
            row = cur.fetchone()

    if row is None:
        return False, "Invalid username or password.", None

    candidate_hash = _hash_password(password, str(row["salt"]))
    if not hmac.compare_digest(candidate_hash, str(row["password_hash"])):
        return False, "Invalid username or password.", None

    return True, "Signed in successfully.", _row_to_user(row)


def get_user_by_id(user_id: int) -> Optional[Dict[str, Any]]:
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM users WHERE id = %s", (int(user_id),))
            row = cur.fetchone()
    return _row_to_user(row)


def set_puter_linked(user_id: int, linked: bool = True, puter_username: str = "") -> None:
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE users SET puter_linked = %s, puter_username = %s WHERE id = %s",
                (bool(linked), (puter_username or "").strip(), int(user_id)),
            )


def set_user_theme(user_id: int, theme: str) -> str:
    safe_theme = "light" if theme == "light" else "dark"
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute("UPDATE users SET theme = %s WHERE id = %s", (safe_theme, int(user_id)))
    return safe_theme


def delete_user_account(user_id: int, password: str) -> Tuple[bool, str]:
    """Permanently delete a user account and all saved data after verifying password."""
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM users WHERE id = %s", (int(user_id),))
            row = cur.fetchone()
            if row is None:
                return False, "Account not found."

            candidate_hash = _hash_password(password or "", str(row["salt"]))
            if not hmac.compare_digest(candidate_hash, str(row["password_hash"])):
                return False, "Incorrect password. Account deletion cancelled."

            cur.execute("DELETE FROM users WHERE id = %s", (int(user_id),))

    return True, "Your account and all saved conversations have been permanently deleted."


def create_conversation(user_id: int, title: str = "New Travel Chat") -> Dict[str, Any]:
    now = _utc_now()
    clean_title = ((title or "").strip() or "New Travel Chat")[:80]
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO conversations (user_id, title, created_at, updated_at)
                VALUES (%s, %s, %s, %s)
                RETURNING *
                """,
                (int(user_id), clean_title, now, now),
            )
            row = cur.fetchone()
            conv_id = int(row["id"])
            cur.execute(
                "UPDATE users SET last_conversation_id = %s WHERE id = %s",
                (conv_id, int(user_id)),
            )
    return dict(row)


def get_user_conversations(user_id: int) -> List[Dict[str, Any]]:
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT c.*, COUNT(m.id)::int AS message_count
                FROM conversations c
                LEFT JOIN messages m ON m.conversation_id = c.id
                WHERE c.user_id = %s
                GROUP BY c.id
                ORDER BY c.updated_at DESC, c.id DESC
                """,
                (int(user_id),),
            )
            rows = cur.fetchall()
    return [dict(r) for r in rows]


def get_conversation_by_id(user_id: int, conversation_id: int) -> Optional[Dict[str, Any]]:
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT * FROM conversations WHERE id = %s AND user_id = %s",
                (int(conversation_id), int(user_id)),
            )
            row = cur.fetchone()
    return dict(row) if row else None


def get_latest_or_create_conversation(user_id: int) -> Dict[str, Any]:
    """Return the user's most recent conversation so they continue right where they left off."""
    user = get_user_by_id(user_id)
    if user and user.get("last_conversation_id"):
        conv = get_conversation_by_id(user_id, int(user["last_conversation_id"]))
        if conv:
            return conv

    convs = get_user_conversations(user_id)
    if convs:
        latest = convs[0]
        set_last_conversation(user_id, int(latest["id"]))
        return latest

    return create_conversation(user_id, "Travel Planning Session")


def set_last_conversation(user_id: int, conversation_id: int) -> None:
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE users SET last_conversation_id = %s WHERE id = %s",
                (int(conversation_id), int(user_id)),
            )


def rename_conversation(user_id: int, conversation_id: int, new_title: str) -> None:
    clean = ((new_title or "").strip() or "Travel Chat")[:80]
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE conversations SET title = %s, updated_at = %s WHERE id = %s AND user_id = %s",
                (clean, _utc_now(), int(conversation_id), int(user_id)),
            )


def delete_conversation(user_id: int, conversation_id: int) -> None:
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM conversations WHERE id = %s AND user_id = %s",
                (int(conversation_id), int(user_id)),
            )
            cur.execute(
                "SELECT id FROM conversations WHERE user_id = %s ORDER BY updated_at DESC, id DESC LIMIT 1",
                (int(user_id),),
            )
            row = cur.fetchone()
            next_id = int(row["id"]) if row else None
            cur.execute(
                "UPDATE users SET last_conversation_id = %s WHERE id = %s",
                (next_id, int(user_id)),
            )


def add_message(
    user_id: int,
    conversation_id: int,
    role: str,
    content: str,
    model: str = "",
    intent: str = "",
    confidence: float = 0.0,
    attachments: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Append a message to a conversation, auto-title from first user message, and update recency."""
    now = _utc_now()
    safe_role = role if role in ("user", "assistant", "system") else "user"
    # Keep persisted attachment metadata lightweight (never store multi-MB base64 dataUrls in DB)
    clean_atts = [
        {"type": str(a.get("type", "file")), "name": str(a.get("name", "attachment"))}
        for a in (attachments or [])
        if isinstance(a, dict)
    ]
    attachments_json = json.dumps(clean_atts, ensure_ascii=False)

    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT * FROM conversations WHERE id = %s AND user_id = %s",
                (int(conversation_id), int(user_id)),
            )
            conv = cur.fetchone()
            if conv is None:
                raise ValueError("Conversation not found or unauthorized.")

            cur.execute(
                """
                INSERT INTO messages
                    (conversation_id, role, content, model, intent, confidence, attachments_json, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING *
                """,
                (
                    int(conversation_id),
                    safe_role,
                    content or "",
                    model or "",
                    intent or "",
                    float(confidence or 0.0),
                    attachments_json,
                    now,
                ),
            )
            row = cur.fetchone()

            new_title = str(conv["title"])
            if safe_role == "user" and new_title in (
                "New Travel Chat",
                "Travel Planning Session",
            ):
                snippet = " ".join((content or "").strip().split())
                if snippet:
                    new_title = snippet[:52] + ("..." if len(snippet) > 52 else "")
                    cur.execute(
                        "UPDATE conversations SET title = %s, updated_at = %s WHERE id = %s",
                        (new_title, now, int(conversation_id)),
                    )
                else:
                    cur.execute(
                        "UPDATE conversations SET updated_at = %s WHERE id = %s",
                        (now, int(conversation_id)),
                    )
            else:
                cur.execute(
                    "UPDATE conversations SET updated_at = %s WHERE id = %s",
                    (now, int(conversation_id)),
                )

            cur.execute(
                "UPDATE users SET last_conversation_id = %s WHERE id = %s",
                (int(conversation_id), int(user_id)),
            )

    item = dict(row)
    item["attachments"] = json.loads(item.pop("attachments_json", "[]") or "[]")
    item["conversation_title"] = new_title
    return item


def get_messages(user_id: int, conversation_id: int) -> List[Dict[str, Any]]:
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id FROM conversations WHERE id = %s AND user_id = %s",
                (int(conversation_id), int(user_id)),
            )
            if cur.fetchone() is None:
                return []

            cur.execute(
                "SELECT * FROM messages WHERE conversation_id = %s ORDER BY id ASC",
                (int(conversation_id),),
            )
            rows = cur.fetchall()

    results: List[Dict[str, Any]] = []
    for r in rows:
        item = dict(r)
        try:
            item["attachments"] = json.loads(item.pop("attachments_json", "[]") or "[]")
        except json.JSONDecodeError:
            item["attachments"] = []
        results.append(item)
    return results

