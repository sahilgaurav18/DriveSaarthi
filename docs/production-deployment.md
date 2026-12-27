# DriveSaarthi — Production Deployment Guide

## 1. Architecture Overview
- **Frontend**: Next.js 15 App Router (`frontend/`) — deploy to **Vercel** (recommended) or any Node 20+ host.
- **Backend**: FastAPI + SQLAlchemy 2.0 + Alembic (`backend/`) — deploy via **`backend/Dockerfile`** on **Render / Railway / Fly.io / Cloud Run** (ideally in the **same cloud region as your Supabase PostgreSQL instance** to minimize latency).
- **Database & Auth**: **Supabase** (PostgreSQL + GoTrue Auth + Storage).

## 2. Required Environment Variables

### Backend (`backend/.env` / Host Secrets — NEVER commit!)
| Variable | Purpose | Production Value |
| --- | --- | --- |
| `ENVIRONMENT` | Disables OpenAPI `/docs` in production | `production` |
| `DATABASE_URL` | Supabase PostgreSQL pooled URL (`sslmode=require` auto-appended) | `postgresql://...` |
| `SUPABASE_URL` | Supabase project base URL | `https://<ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | Public GoTrue key used for password login/signup/recovery | `<anon key>` |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Admin API key (NEVER expose to frontend) | `<service role key>` |
| `SUPABASE_JWT_ISSUER` | Expected JWT `iss` claim | `https://<ref>.supabase.co/auth/v1` |
| `SUPABASE_JWKS_URL` | Asymmetric JWKS endpoint | `https://<ref>.supabase.co/auth/v1/.well-known/jwks.json` |
| `SUPABASE_STORAGE_BUCKET` | Private document upload bucket | `drivesaarthi-documents` |
| `ALLOWED_ORIGINS` | Strict comma-separated frontend origins (HTTPS in prod) | `https://app.yourdomain.com` |
| `API_PREFIX` | Versioned API prefix | `/api/v1` |

### Frontend (`frontend/.env.local` / Vercel Environment Variables)
| Variable | Purpose | Production Value |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Public FastAPI API base URL (HTTPS in prod) | `https://api.yourdomain.com/api/v1` |

> Never put `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, or SMTP credentials in `frontend/` or any `NEXT_PUBLIC_*` variable.

## 3. Supabase Dashboard Checklist (Required Before Launch)
1. **Authentication → URL Configuration**:
   - Set **Site URL** to `https://app.yourdomain.com`.
   - Add Redirect URLs:
     - `https://app.yourdomain.com/auth/reset-password`
     - `https://app.yourdomain.com/student/login`
     - `http://localhost:3001/auth/reset-password` (local dev)
     - `http://localhost:3001/student/login` (local dev)
2. **Authentication → SMTP Settings**:
   - Configure a custom SMTP provider (Resend, Postmark, AWS SES, or Brevo) so password-recovery emails deliver reliably. Without custom SMTP, Supabase rate-limits built-in emails heavily.
3. **Authentication → Email Confirmation**:
   - Enable **Confirm email** for student sign-up. Student admission records are linked only after Supabase confirms ownership of the registered email; approved students then receive their school-scoped portal membership.
   - Owner self-registration (`register-owner` and `/auth/register`) continues to handle either confirmation mode.
4. **Database RLS**:
   - All **21 public tables** have `ROW LEVEL SECURITY` enabled via Alembic migrations (`0001`–`0003`).
   - Because FastAPI connects directly via SQLAlchemy (server-side DB role) and enforces RBAC + `school_id` isolation, zero permissive `anon`/`authenticated` PostgREST policies exist — blocking direct browser access to tenant tables via the Supabase REST API.

## 4. Database Migrations & Health Checks
- Migrations run automatically on container start (`alembic upgrade head` in `backend/Dockerfile`), or run manually:
  ```powershell
  cd D:\DriveSaarthi\backend
  .\venv\Scripts\Activate.ps1
  alembic upgrade head
  ```
- Migration `0007_enquiry_admission_lifecycle` is additive: it adds verified account links, enquiry visibility and approval fields, admission states, and audit history. It does not delete existing rows. Before production deployment, check for duplicate student-account links within a school; the migration intentionally stops for manual resolution rather than merging records.
- Migrations `0009_vehicle_instructor_assignment` and `0010_enquiry_service_statuses` add the vehicle's primary instructor assignment and staff-managed enquiry lifecycle states. They preserve existing student, vehicle, and enquiry records; apply them with `alembic upgrade head` before deploying API/frontend changes.
- New admissions remain pending until authorized Staff/Owner confirmation. Linking an account requires verified email ownership, and student portal services remain unavailable until the admission is approved.
- All four portals read and update shared school-scoped records through FastAPI. Dashboard refresh is periodic and on browser focus; confirm the database migration is current and the API is reachable when verifying cross-portal changes.
- **Liveness probe**: `GET /health` → `200 OK`
- **Database probe**: `GET /health/db` → `200 OK` (`503` if DB unreachable)

## 5. Production Notes & Known Caveats
- **Rate limiting**: `backend/app/core/rate_limit.py` uses an in-memory per-process sliding window. For multi-replica horizontal scaling behind a load balancer, enforce rate limits at your edge proxy / CDN (Cloudflare / Nginx / API Gateway) or move buckets to a shared store.
- **HTTPS**: Always terminate TLS at your reverse proxy / host (`uvicorn --proxy-headers` is already configured in `Dockerfile`).
- **Regional co-location**: Deploy FastAPI in the same region as Supabase PostgreSQL so `GET /api/v1/reports/dashboard` (1 SQL query) and CRUD calls run in tens of milliseconds instead of ~900 ms cross-region dev latency.

