# DriveSaarthi — Phase 1 Database Schema

Target database: **PostgreSQL 16** (with `btree_gist` extension enabled in `0001_phase1_auth_and_school.py`).
Reference DDL: `database/schema/schema.sql`.

## Phase 1 Tables
- **`schools`**: Multi-branch-ready driving school profile (seeded: FirstGear Driving School, Pune).
- **`school_settings`**: Per-school configurable business rules (`gst_rate_percent`, `extra_lesson_fee`, `lesson_start_time`, `lesson_end_time`, `late_cancel_hours`, `min_days_ll_to_test`, `ll_validity_months`).
- **`users`**: Authentication records with `user_role` enum (`owner`, `staff`, `instructor`, `student`, `parent`), unique `email` and `phone`, and bcrypt password hashes.
- **`refresh_tokens`**: SHA-256 hashed refresh tokens supporting rotation and explicit revocation on logout.

## Upcoming Phase 3 Exclusion Constraints (PostgreSQL)
See `database/schema/schema.sql` for the `EXCLUDE USING gist` definitions enforcing zero instructor and vehicle overlap via `tstzrange(start_at, end_at, '[)')`.

