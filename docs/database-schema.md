# DriveSaarthi — Database Schema

Target database: **PostgreSQL 16** (with `btree_gist` extension enabled in `0001_phase1_auth_and_school.py`).
Reference DDL: `database/schema/schema.sql`.

## Shared portal data

The Owner, Staff, Instructor, and Student portals use the same FastAPI API and
school-scoped PostgreSQL records. A `students` row is the shared student
identity; its optional `user_id` links the row to the student's login account.
Admissions and enrollments, invoices and payments, bookings, attendance
(booking outcomes), and instructor progress evaluations remain related to that
identity rather than being copied into portal-specific records.

API authorization scopes school records by the authenticated user's active
school membership. Instructor student and vehicle reads are further restricted
to assigned students and vehicles; Student API reads are restricted to the
authenticated student's own records. Frontend refresh-on-focus and periodic
API refresh keep dashboards current without treating browser state as the
source of truth.

## Core tables

- **`schools`**: Multi-branch-ready driving school profile (seeded: FirstGear Driving School, Pune).
- **`school_settings`**: Per-school configurable business rules (`gst_rate_percent`, `extra_lesson_fee`, `lesson_start_time`, `lesson_end_time`, `late_cancel_hours`, `min_days_ll_to_test`, `ll_validity_months`).
- **`users`**: Authentication records with `user_role` enum (`owner`, `staff`, `instructor`, `student`, `parent`), unique `email` and `phone`, and bcrypt password hashes.
- **`refresh_tokens`**: SHA-256 hashed refresh tokens supporting rotation and explicit revocation on logout.
- **`school_members`**: School-scoped portal roles and membership state.
- **`students` / `enrollments`**: One school student record and its course/admission lifecycle.
- **`invoices` / `payments`**: Fee balances and payment history attached to the student and enrollment.
- **`instructors` / `vehicles` / `bookings`**: Training assignments and driving schedules; vehicle primary instructor assignment is stored on `vehicles.assigned_instructor_id`.
- **`lesson_progress` / booking outcomes**: Instructor evaluations and completed, missed, or rescheduled lessons.
- **`enquiries` / `enquiry_notes`**: Enquiry state and public or internal response history. Ordinary staff responses do not require owner approval; sensitive operations retain their separate approval workflow.

Enquiry lifecycle states include `new`, `assigned`, `in_progress`, `responded`,
and `closed`; legacy lead and admission-conversion states are retained for
existing records.

## Upcoming Phase 3 Exclusion Constraints (PostgreSQL)
See `database/schema/schema.sql` for the `EXCLUDE USING gist` definitions enforcing zero instructor and vehicle overlap via `tstzrange(start_at, end_at, '[)')`.

