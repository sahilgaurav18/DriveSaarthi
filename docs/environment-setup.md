# DriveSaarthi — Environment Setup Guide

This guide explains how to configure local environment files safely for both the **Next.js frontend** and the **FastAPI backend** without committing credentials to GitHub.

---

## 1. Environment Files Overview

| File | Committed to Git? | Purpose |
|------|-------------------|---------|
| `.env.example` | Yes | Combined root reference template |
| `frontend/.env.example` | Yes | Safe frontend variable template |
| `frontend/.env.local` | **No (ignored)** | Your local frontend configuration |
| `backend/.env.example` | Yes | Safe backend variable template |
| `backend/.env` | **No (ignored)** | Your local backend credentials & secrets |

> Never commit `.env`, `.env.local`, database passwords, JWT signing keys, or private API keys.

---

## 2. Public vs Private Variables

### Frontend (`frontend/.env.local`) — Public Only
In Next.js, any variable prefixed with `NEXT_PUBLIC_` is bundled into client-side JavaScript and visible in the browser.

| Variable | Visibility | Example Value | Purpose |
|----------|------------|---------------|---------|
| `NEXT_PUBLIC_API_URL` | **Public** | `http://localhost:8000/api/v1` | Base URL the frontend uses to reach the FastAPI v1 API |

> Do **not** add `DATABASE_URL`, `JWT_SECRET_KEY`, `POSTGRES_PASSWORD`, or private keys to `frontend/.env.local`.

### Backend (`backend/.env`) — Private (Server-Only)

| Variable | Visibility | Purpose |
|----------|------------|---------|
| `POSTGRES_DB` | Private | Local PostgreSQL database name |
| `POSTGRES_USER` | Private | Local PostgreSQL username |
| `POSTGRES_PASSWORD` | **Secret** | Local PostgreSQL password |
| `DATABASE_URL` | **Secret** | Full SQLAlchemy/psycopg connection string |
| `APP_NAME` | Config | Display name for FastAPI app / OpenAPI docs |
| `APP_ENV` | Config | Environment name (`development`, `staging`, `production`) |
| `DEBUG` | Config | Enables debug mode locally (`false` in production) |
| `API_V1_PREFIX` | Config | Route prefix for v1 API endpoints (`/api/v1`) |
| `CORS_ORIGINS` | Config | Comma-separated allowed frontend origins (`http://localhost:3000,http://localhost:3001`) |
| `JWT_SECRET_KEY` | **Secret** | Random secret used to sign JWT access/refresh tokens |
| `JWT_ALGORITHM` | Config | JWT signing algorithm (`HS256`) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Config | Access token lifetime in minutes |
| `REFRESH_TOKEN_EXPIRE_DAYS` | Config | Refresh token lifetime in days |
| `DEFAULT_GST_RATE_PERCENT` | Default Rule | Configurable GST rate applied to school fees (`18.00`) |
| `DEFAULT_EXTRA_LESSON_FEE` | Default Rule | Fee per extra driving lesson in INR (`450.00`) |
| `LESSON_WINDOW_START_HOUR` | Default Rule | Earliest lesson hour (`6` = 6 AM) |
| `LESSON_WINDOW_END_HOUR` | Default Rule | Latest lesson hour (`20` = 8 PM) |
| `LATE_CANCEL_HOURS` | Default Rule | Cutoff hours before start for late cancellation (`3`) |
| `MIN_DAYS_LL_TO_TEST` | Default Rule | Minimum days after Learner's Licence before DL test (`30`) |
| `LL_VALIDITY_MONTHS` | Default Rule | Learner's Licence validity window in months (`6`) |

> **Current repo note:** On the `frontend-sahil` branch, Python files inside `backend/` are currently empty skeletons. Confirm any additional variables with the backend developer (`backend-roshan`) once the FastAPI implementation is synced.

---

## 3. Local Frontend Setup

```powershell
cd frontend
Copy-Item .env.example .env.local   # skip if .env.local already exists
npm install
npm run dev
```

Frontend runs at **`http://localhost:3001`** (configured in `frontend/package.json`).

### Configuring the Frontend API URL
Update `NEXT_PUBLIC_API_URL` in `frontend/.env.local`:
- Local FastAPI backend: `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1`
- Staging/production API: set it in your hosting platform's environment settings (e.g., Vercel Environment Variables) — never hardcode secrets.
- Restart `npm run dev` whenever you edit `frontend/.env.local`.

---

## 4. Local Backend Setup

```powershell
cd backend
Copy-Item .env.example .env         # skip if .env already exists
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Generate a strong local `JWT_SECRET_KEY`:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Update `POSTGRES_PASSWORD`, `DATABASE_URL`, and `JWT_SECRET_KEY` inside `backend/.env` with your own local values, ensure PostgreSQL is running, then run migrations and start FastAPI (once backend code is populated):

```powershell
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Make sure `CORS_ORIGINS` includes `http://localhost:3001` so the Next.js dev server can call the API without CORS errors.

---

## 5. Starting Both Servers

Open two terminals from the repository root:

**Terminal 1 — Backend (port 8000):**
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

**Terminal 2 — Frontend (port 3001):**
```powershell
cd frontend
npm run dev
```

---

## 6. New Collaborator Checklist

1. Clone the repository and check out your working branch (`frontend-sahil`, `backend-roshan`, etc.).
2. Copy `frontend/.env.example` → `frontend/.env.local` and verify `NEXT_PUBLIC_API_URL`.
3. Copy `backend/.env.example` → `backend/.env` and replace all placeholder values with your own local database and JWT values.
4. Run `git status` before every commit and confirm **neither** `frontend/.env.local` nor `backend/.env` appears in staged or untracked files.
5. Never share real `.env` files over chat or email — share only `.env.example` updates via Git.

