<div align="center">

# ✈️ T-800 Personal Travel Chatbot

**A 100% Pure GenAI Personal Travel Assistant powered by Puter.js, FastAPI, Neon Postgres, and Vercel.**

[![Live App](https://img.shields.io/badge/Live_Demo-Vercel-E11D48?style=for-the-badge&logo=vercel&logoColor=white)](https://travel-chatbot-gamma.vercel.app/)
[![GenAI Console](https://img.shields.io/badge/GenAI_Console-%2Fapp-0F1420?style=for-the-badge&logo=openai&logoColor=white)](https://travel-chatbot-gamma.vercel.app/app)
[![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Fluid_Compute-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Neon Postgres](https://img.shields.io/badge/Neon-Postgres-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://neon.tech/)
[![Puter.js](https://img.shields.io/badge/AI-Puter.js_v2-111827?style=for-the-badge)](https://js.puter.com/v2/)

</div>

---

## 🌐 Live Links

| Route | URL | Description |
| :--- | :--- | :--- |
| **Homepage (`/`)** | [travel-chatbot-gamma.vercel.app](https://travel-chatbot-gamma.vercel.app/) | Stitch-designed landing page, interactive UI gallery, theme toggle & creator credits |
| **GenAI Console (`/app`)** | [travel-chatbot-gamma.vercel.app/app](https://travel-chatbot-gamma.vercel.app/app) | T-800 Personal Travel Chatbot workspace with multi-model LLM, Vision & voice |
| **Health Check** | [/api/health?deep=1](https://travel-chatbot-gamma.vercel.app/api/health?deep=1) | Live status check for FastAPI runtime, Neon Postgres tables & JWT configuration |

> **Backup alias:** [travel-chatbot-telur-rebus.vercel.app](https://travel-chatbot-telur-rebus.vercel.app/)

---

## ✨ Key Features

- **100% Pure GenAI Experience** — Natural, freeform travel planning for custom day-by-day itineraries, hidden neighborhood gems, local food guides, daily budgets, and packing checklists.
- **Multi-Model AI via Puter.js v2** — Dynamically lists and switches between leading models (`gpt-4o-mini`, `gpt-4o`, `claude-sonnet-4`, `gemini-2.5-flash`, `deepseek-chat`, `o3-mini`, and more) directly under the user's Puter.js session.
- **Multimodal Attachments** — Drag & drop, paste, or upload **travel photos/screenshots** (Vision analysis), **CSV / text / JSON / Markdown files**, and **audio clips** inside the chat console.
- **Voice Dictation & Audio Transcription** — Built-in multi-language voice input (`EN-US`, `ID-ID`, `EN-GB`, `JA-JP`, `ES-ES`, `FR-FR`, `ZH-CN`) using the Web Speech API with automatic `puter.ai.speech2txt()` fallback and optional Auto-Send.
- **Rich Markdown & Table Export** — Safe GFM Markdown rendering with styled travel tables, one-click **Copy**, and **Export CSV** actions.
- **Cloud-Synced Accounts & Conversations** — PBKDF2-HMAC-SHA256 password hashing, stateless HS256 JWT sessions (`auth_tokens.py`), first-time Puter.js onboarding gate, auto-titled conversation history, and permanent account deletion backed by **Neon Serverless Postgres**.
- **Synced Light / Dark Mode** — Theme preference persists smoothly across both the Homepage (`/`) and Chatbot Console (`/app`) via `localStorage` and Postgres.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    User["Traveler Browser"] --> Home["/ (public/index.html)"]
    User --> App["/app (public/app.html)"]
    Home -- "Live Web App CTA" --> App
    App -- "LLM · Vision · Speech2Txt" --> Puter["Puter.js v2 Cloud AI"]
    App -- "Auth · Conversations · Theme" --> API["FastAPI (app.py) on Vercel"]
    API -- "Stateless HS256 JWT" --> JWT["auth_tokens.py"]
    API -- "psycopg (Pooled)" --> DB["Neon Serverless Postgres"]
```

---

## 🔌 Where Puter.js Is Used

| File | Lines | Purpose |
| :--- | :--- | :--- |
| [`public/app.html`](public/app.html#L9) | `9` | Loads the Puter.js v2 SDK (`https://js.puter.com/v2/`) |
| [`public/app-chat.js`](public/app-chat.js#L311-L313) | `311–313` | `puter.ai.speech2txt()` — transcribes live microphone recordings |
| [`public/app-chat.js`](public/app-chat.js#L394-L398) | `394–398` | `puter.ai.speech2txt()` — transcribes uploaded audio attachments |
| [`public/app-chat.js`](public/app-chat.js#L485-L490) | `485–490` | `puter.ai.chat()` — multimodal Vision call for attached images |
| [`public/app-chat.js`](public/app-chat.js#L498) | `498` | `puter.ai.chat()` — main multi-turn freeform GenAI chat call |
| [`public/app-core.js`](public/app-core.js#L277-L369) | `277–369` | `puter.auth.*` — onboarding gate, sign-in popup & status pill |
| [`public/app-core.js`](public/app-core.js#L376-L381) | `376–381` | `puter.ai.listModels()` — populates the model dropdown dynamically |
| [`public/app-pages.js`](public/app-pages.js#L16-L34) | `16–34` | `puter.auth.*` — reconnect or switch Puter.js account in settings |
| [`app.py`](app.py#L225-L238) · [`database.py`](database.py#L237-L243) | `225–238` / `237–243` | `POST /api/puter-linked` — persists linked Puter.js status & username |

---

## 📁 Project Structure

```text
travel-chatbot-vercel/
├── app.py                  # FastAPI entrypoint (API routes + static fallback routes)
├── database.py             # Neon Serverless Postgres layer (users, conversations, messages)
├── auth_tokens.py          # Stateless HS256 JWT issuance & verification
├── requirements.txt        # Minimal Python deps (fastapi, uvicorn, psycopg, PyJWT, python-dotenv)
├── vercel.json             # Vercel config (cleanUrls: true, region: sin1)
├── .python-version         # Pinned Python 3.12 runtime
├── .env.example            # Required environment variable template
├── README.md               # Project documentation
└── public/                 # Static frontend served via Vercel Edge CDN
    ├── index.html          # Project Homepage (/)
    ├── app.html            # T-800 GenAI Travel Console (/app)
    ├── style.css           # Light/Dark themes & T-800 HUD styling
    ├── app-core.js         # Auth flows, theme sync, Puter.js gate & Markdown renderer
    ├── app-chat.js         # GenAI chat loop, attachments, Vision & voice recognition
    ├── app-pages.js        # Account & Security view + initial session bootstrap
    └── favicon.svg         # T-800 optical scanner icon
```

---

## 📡 API Endpoints

| Method | Endpoint | Auth | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/health` | Public | Lightweight runtime health check (`?deep=1` also checks DB & JWT) |
| `POST` | `/api/auth/register` | Public | Register a new account and create an initial conversation |
| `POST` | `/api/auth/login` | Public | Authenticate user and issue a 7-day HS256 JWT |
| `GET` | `/api/auth/me` | JWT | Bootstrap current user, conversations & active messages |
| `POST` | `/api/auth/delete-account` | JWT | Verify password and permanently delete account & chat history |
| `POST` | `/api/puter-linked` | JWT | Save linked Puter.js status and username |
| `POST` | `/api/theme` | JWT | Persist user's `dark` / `light` theme preference |
| `GET` | `/api/conversations` | JWT | List user conversations ordered by most recently updated |
| `POST` | `/api/conversations` | JWT | Create a new travel conversation |
| `GET` | `/api/conversations/{id}` | JWT | Select a conversation and load its messages |
| `DELETE` | `/api/conversations/{id}` | JWT | Delete a conversation and return the next active thread |
| `POST` | `/api/messages` | JWT | Save a user or assistant message (lightweight attachment metadata only) |

---

## ⚙️ Environment Variables

Configure these in **Vercel Project Settings → Environment Variables** (or in `.env.local` for local dev):

| Variable | Required | Description |
| :--- | :---: | :--- |
| `DATABASE_URL` | ✅ | Neon Serverless Postgres connection string (auto-injected by Vercel Marketplace) |
| `JWT_SECRET` | ✅ | High-entropy secret used to sign stateless HS256 session tokens |

---

## 🚀 Local Development

```powershell
cd C:\Users\Mikhail\.gemini\antigravity\scratch\travel-chatbot-vercel

# 1. Create and activate a virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# 2. Install dependencies
pip install -r requirements.txt

# 3. Configure environment variables
Copy-Item .env.example .env.local
# Edit .env.local and fill in DATABASE_URL and JWT_SECRET

# 4. Run the FastAPI server locally
uvicorn app:app --reload --port 8000
```

Then open:
- **Homepage:** `http://127.0.0.1:8000/`
- **GenAI Console:** `http://127.0.0.1:8000/app`
- **API Docs:** `http://127.0.0.1:8000/api/docs`

---

## ☁️ Deployment Notes

- Deployed on **Vercel** with **FastAPI Fluid Compute** in the **`sin1` (Singapore)** region.
- `vercel.json` enables `"cleanUrls": true` so `public/app.html` resolves cleanly at `/app` via Vercel's Edge CDN, while `app.py` provides matching fallback routes for local development.
- Only lightweight attachment metadata (`type`, `name`) is persisted to Postgres — images and audio are processed directly through Puter.js in the browser.

---

## 👥 Creators

| Name | Role |
| :--- | :--- |
| **Mikhail Elyaskoor Suryana** | Co-Creator · UI & GenAI Design |
| **Kennard Eggbert Wibowo** | Co-Creator · Puter.js & Full-Stack |

---

<div align="center">
  <sub>Built with ❤️ using Puter.js GenAI · FastAPI · Neon Postgres · Vercel</sub>
</div>
