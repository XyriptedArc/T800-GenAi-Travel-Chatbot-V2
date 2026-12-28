# ✈️ T-800 Personal Travel Chatbot (Pure GenAI · Vercel + FastAPI + Neon Postgres + Puter.js)

Serverless Vercel edition of the **T-800 Personal Travel Chatbot**, powered 100% by Generative AI:
- **Project Homepage (`/` → `public/index.html`)** — Project overview, interactive interface gallery, Light/Dark mode toggle, creator credits (**Mikhail Elyaskoor Suryana** & **Kennard Eggbert Wibowo**), and direct **Live Web App** launchers.
- **T-800 GenAI Travel Console (`/app` → `public/app.html`)** — Single-page chat workspace powered by **Puter.js GenAI** (multi-model freeform LLM chat, Vision photo/image analysis, direct file/CSV attachment context, and Web Speech + `speech2txt` voice dictation).
- **FastAPI Serverless Function (`app.py`)** running on **Vercel Fluid Compute** (`sin1` Singapore).
- **Neon Serverless Postgres (`database.py`)** + **Stateless HS256 JWTs (`auth_tokens.py`)** for persistent user accounts, theme sync, Puter.js account linking, and saved multi-turn conversations.

## Environment Variables (Configured on Vercel)
- `DATABASE_URL` — Auto-provisioned by the **Neon Postgres** Vercel Marketplace integration.
- `JWT_SECRET` — Secret key for signing stateless session JWTs.

## Local Development
```powershell
cd C:\Users\Mikhail\.gemini\antigravity\scratch\travel-chatbot-vercel
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
# Copy .env.example to .env.local and fill in DATABASE_URL + JWT_SECRET
.\.venv\Scripts\uvicorn app:app --reload --port 8000
```
