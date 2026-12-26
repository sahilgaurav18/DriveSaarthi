# DriveSaarthi — FirstGear Driving School, Pune

Management system for **FirstGear Driving School, Pune** (12 cars, 6 scooters, 10 instructors, ~120 new learners/month).

## Tech Stack
- **Frontend**: Next.js 15, TypeScript, Tailwind CSS v4 (`frontend/`)
- **Backend**: FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2 (`backend/`)
- **Database**: PostgreSQL 16 (with `btree_gist` exclusion constraints for zero double booking)
- **Auth**: JWT access + refresh tokens with role-based access control (`owner`, `staff`, `instructor`, `student`, `parent`)

## Build Phases
1. **Phase 1 (Current)** — Folder structure, PostgreSQL/Alembic database foundation, JWT authentication & role dashboards
2. **Phase 2** — Enquiries, trials, students (documents + signature), instructors, vehicles, courses
3. **Phase 3** — Lesson booking, shift checks, exclusion constraints, rescheduling & 3-hour late-cancel rule
4. **Phase 4** — Lesson progress, simulator/theory tracking, itemized GST + govt fee billing, payments & instructor pay
5. **Phase 5** — Licence tracking (30-day test rule, 6-month expiry), reminders & vehicle care
6. **Phase 6** — Owner reports dashboard & practice tests

## Quick Start (PostgreSQL)

```bash
# 1. Start PostgreSQL (or point backend/.env DATABASE_URL to your Postgres server)
docker compose up -d

# 2. Backend setup
cd backend
cp ../.env.example .env   # update DATABASE_URL & JWT_SECRET_KEY
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head
python -m app.db_seed     # loads FirstGear Driving School & sample role accounts
uvicorn app.main:app --reload --port 8000

# 3. Frontend setup (in a second terminal)
cd frontend
npm install
npm run dev -- --port 3001
```

## Phase 1 Sample Seed Accounts
All Phase 1 accounts are created by `database/seeds/seed_phase1.py` (invoked via `python -m app.db_seed`) for local testing only:

| Role | Email | Password |
|------|-------|----------|
| Owner | `owner@firstgear.in` | `Owner@123` |
| Staff | `staff@firstgear.in` | `Staff@123` |
| Instructor | `instructor@firstgear.in` | `Instructor@123` |
| Student | `student@firstgear.in` | `Student@123` |
| Parent | `parent@firstgear.in` | `Parent@123` |

