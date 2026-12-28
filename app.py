"""
FastAPI entrypoint (`app`) for T-800 Personal Travel Chatbot on Vercel Fluid Compute (Pure GenAI Edition).
Serves the Single-Page T-800 HUD UI (from public/) and authenticated JSON endpoints
backed by Neon Serverless Postgres for user accounts, theme sync, and saved Puter.js GenAI conversations.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Optional

try:
    from dotenv import load_dotenv

    load_dotenv(".env.local")
    load_dotenv()
except ImportError:
    pass

from fastapi import Depends, FastAPI, Header, HTTPException, Response
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel, Field

import database as db
from auth_tokens import issue_token_for_user, resolve_token

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "public"

app = FastAPI(
    title="T-800 Personal Travel Chatbot API (Pure GenAI)",
    version="3.0.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)


# ==================== AUTH DEPENDENCY ====================
def require_current_user(
    x_auth_token: Optional[str] = Header(default=None, alias="X-Auth-Token"),
    authorization: Optional[str] = Header(default=None, alias="Authorization"),
) -> Dict[str, Any]:
    raw_tok = x_auth_token or authorization or ""
    user_id = resolve_token(raw_tok)
    if user_id is None:
        raise HTTPException(status_code=401, detail="Invalid or expired session token.")
    user = db.get_user_by_id(user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="Account no longer exists.")
    return user


# ==================== REQUEST SCHEMAS ====================
class AuthCredentials(BaseModel):
    username: str = ""
    password: str = ""
    theme: str = "dark"


class DeleteAccountBody(BaseModel):
    password: str = ""


class PuterLinkBody(BaseModel):
    puter_username: str = ""


class ThemeBody(BaseModel):
    theme: str = "dark"


class CreateConversationBody(BaseModel):
    title: str = "New Travel Chat"


class MessageBody(BaseModel):
    conversation_id: int
    role: str = "user"
    content: str = ""
    model: str = ""
    attachments: List[Dict[str, Any]] = Field(default_factory=list)


# ==================== HELPERS ====================
def _build_session_bootstrap(user: Dict[str, Any]) -> Dict[str, Any]:
    active_conv = db.get_latest_or_create_conversation(user["id"])
    convs = db.get_user_conversations(user["id"])
    msgs = db.get_messages(user["id"], int(active_conv["id"]))
    return {
        "user": user,
        "conversations": convs,
        "active_conversation": active_conv,
        "messages": msgs,
    }


# ==================== STATIC FALLBACK ROUTES ====================
# On Vercel, public/* files are served directly from the Edge CDN; these routes ensure
# `/` and local `uvicorn app:app --reload` resolve identically without app.mount().
@app.get("/", include_in_schema=False)
def serve_index() -> Response:
    idx_path = PUBLIC_DIR / "index.html"
    if idx_path.exists():
        return FileResponse(idx_path, media_type="text/html; charset=utf-8")
    return RedirectResponse("/index.html", status_code=307)


@app.get("/app", include_in_schema=False)
@app.get("/app.html", include_in_schema=False)
def serve_app() -> Response:
    app_path = PUBLIC_DIR / "app.html"
    if app_path.exists():
        return FileResponse(app_path, media_type="text/html; charset=utf-8")
    return RedirectResponse("/app.html", status_code=307)


@app.get("/style.css", include_in_schema=False)
def serve_css() -> Response:
    css_path = PUBLIC_DIR / "style.css"
    if css_path.exists():
        return FileResponse(css_path, media_type="text/css; charset=utf-8")
    raise HTTPException(status_code=404, detail="style.css not found")


@app.get("/app-core.js", include_in_schema=False)
def serve_js_core() -> Response:
    p = PUBLIC_DIR / "app-core.js"
    if p.exists():
        return FileResponse(p, media_type="application/javascript; charset=utf-8")
    raise HTTPException(status_code=404, detail="app-core.js not found")


@app.get("/app-chat.js", include_in_schema=False)
def serve_js_chat() -> Response:
    p = PUBLIC_DIR / "app-chat.js"
    if p.exists():
        return FileResponse(p, media_type="application/javascript; charset=utf-8")
    raise HTTPException(status_code=404, detail="app-chat.js not found")


@app.get("/app-pages.js", include_in_schema=False)
def serve_js_pages() -> Response:
    p = PUBLIC_DIR / "app-pages.js"
    if p.exists():
        return FileResponse(p, media_type="application/javascript; charset=utf-8")
    raise HTTPException(status_code=404, detail="app-pages.js not found")


@app.get("/favicon.svg", include_in_schema=False)
@app.get("/favicon.ico", include_in_schema=False)
def serve_favicon() -> Response:
    ico_path = PUBLIC_DIR / "favicon.svg"
    if ico_path.exists():
        return FileResponse(ico_path, media_type="image/svg+xml")
    return RedirectResponse("/favicon.svg", status_code=307)


@app.get("/api/health")
def health_check(deep: bool = False) -> Dict[str, Any]:
    if not deep:
        return {"status": "ok", "runtime": "vercel-fastapi", "mode": "pure-genai"}

    db.init_db()
    with db._connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT COUNT(*) AS table_count FROM information_schema.tables WHERE table_schema = 'public'"
            )
            row = cur.fetchone() or {}
            table_count = int(row.get("table_count", 0))

    probe_tok = issue_token_for_user(0, "__health_probe__")
    jwt_ok = resolve_token(probe_tok) == 0

    return {
        "status": "ok",
        "runtime": "vercel-fastapi",
        "mode": "pure-genai",
        "database": {"connected": True, "public_tables": table_count},
        "jwt_configured": jwt_ok,
    }


# ==================== AUTHENTICATION & ACCOUNT ====================
@app.post("/api/auth/register")
def api_register(body: AuthCredentials) -> Dict[str, Any]:
    ok, msg, user = db.register_user(body.username, body.password, theme=body.theme)
    if not ok or user is None:
        raise HTTPException(status_code=400, detail=msg)

    db.create_conversation(user["id"], "Travel Planning Session")
    refreshed = db.get_user_by_id(user["id"]) or user
    token = issue_token_for_user(refreshed["id"], refreshed["username"])
    boot = _build_session_bootstrap(refreshed)
    return {"ok": True, "message": msg, "token": token, **boot}


@app.post("/api/auth/login")
def api_login(body: AuthCredentials) -> Dict[str, Any]:
    ok, msg, user = db.authenticate_user(body.username, body.password)
    if not ok or user is None:
        raise HTTPException(status_code=401, detail=msg)

    token = issue_token_for_user(user["id"], user["username"])
    boot = _build_session_bootstrap(user)
    return {"ok": True, "message": msg, "token": token, **boot}


@app.get("/api/auth/me")
def api_me(user: Dict[str, Any] = Depends(require_current_user)) -> Dict[str, Any]:
    return {"ok": True, **_build_session_bootstrap(user)}


@app.post("/api/auth/delete-account")
def api_delete_account(
    body: DeleteAccountBody,
    user: Dict[str, Any] = Depends(require_current_user),
) -> Dict[str, Any]:
    ok, msg = db.delete_user_account(user["id"], body.password)
    if not ok:
        raise HTTPException(status_code=400, detail=msg)
    return {"ok": True, "message": msg}


@app.post("/api/puter-linked")
def api_puter_linked(
    body: PuterLinkBody,
    user: Dict[str, Any] = Depends(require_current_user),
) -> Dict[str, Any]:
    clean_name = (body.puter_username or "").strip() or "Connected"
    db.set_puter_linked(user["id"], True, clean_name)
    updated = db.get_user_by_id(user["id"])
    return {
        "ok": True,
        "puter_linked": True,
        "puter_username": clean_name,
        "user": updated,
    }


@app.post("/api/theme")
def api_set_theme(
    body: ThemeBody,
    user: Dict[str, Any] = Depends(require_current_user),
) -> Dict[str, Any]:
    saved = db.set_user_theme(user["id"], body.theme)
    return {"ok": True, "theme": saved}


# ==================== CONVERSATIONS & CHAT ====================
@app.get("/api/conversations")
def api_list_conversations(
    user: Dict[str, Any] = Depends(require_current_user),
) -> Dict[str, Any]:
    return {"ok": True, "conversations": db.get_user_conversations(user["id"])}


@app.post("/api/conversations")
def api_create_conversation(
    body: CreateConversationBody,
    user: Dict[str, Any] = Depends(require_current_user),
) -> Dict[str, Any]:
    conv = db.create_conversation(user["id"], body.title)
    convs = db.get_user_conversations(user["id"])
    return {"ok": True, "conversation": conv, "messages": [], "conversations": convs}


@app.get("/api/conversations/{conv_id}")
def api_select_conversation(
    conv_id: int,
    user: Dict[str, Any] = Depends(require_current_user),
) -> Dict[str, Any]:
    conv = db.get_conversation_by_id(user["id"], conv_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    db.set_last_conversation(user["id"], conv_id)
    msgs = db.get_messages(user["id"], conv_id)
    return {"ok": True, "conversation": conv, "messages": msgs}


@app.delete("/api/conversations/{conv_id}")
def api_delete_conversation(
    conv_id: int,
    user: Dict[str, Any] = Depends(require_current_user),
) -> Dict[str, Any]:
    db.delete_conversation(user["id"], conv_id)
    nxt = db.get_latest_or_create_conversation(user["id"])
    msgs = db.get_messages(user["id"], int(nxt["id"]))
    convs = db.get_user_conversations(user["id"])
    return {
        "ok": True,
        "active_conversation": nxt,
        "messages": msgs,
        "conversations": convs,
    }


@app.post("/api/messages")
def api_add_message(
    body: MessageBody,
    user: Dict[str, Any] = Depends(require_current_user),
) -> Dict[str, Any]:
    try:
        saved = db.add_message(
            user_id=user["id"],
            conversation_id=body.conversation_id,
            role=body.role,
            content=body.content,
            model=body.model,
            intent="",
            confidence=0.0,
            attachments=body.attachments,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    convs = db.get_user_conversations(user["id"])
    return {"ok": True, "message": saved, "conversations": convs}
