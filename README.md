# 🚗 DriveSaarthi — FirstGear Driving School, Pune

**A Smart Driving School Management & Operations Platform**

> Streamlining admissions, learner management, instructor scheduling, vehicle allocation, lesson bookings, payments, and driving licence tracking through one centralized management system.

<p align="center">

![Project Status](https://img.shields.io/badge/Project-Active_Development-blue)
![Frontend](https://img.shields.io/badge/Frontend-Next.js_15-black)
![Backend](https://img.shields.io/badge/Backend-FastAPI-009688)
![Database](https://img.shields.io/badge/Database-PostgreSQL_16-336791)
![Language](https://img.shields.io/badge/Language-TypeScript%20%7C%20Python-blue)

</p>

---

## 📌 Table of Contents

1. [Project Overview](#-project-overview)
2. [About FirstGear Driving School](#-about-firstgear-driving-school)
3. [Problem Statement](#-problem-statement)
4. [Project Objectives](#-project-objectives)
5. [Key Features](#-key-features)
6. [User Roles and Permissions](#-user-roles-and-permissions)
7. [Core Business Workflows](#-core-business-workflows)
8. [Technology Stack](#-technology-stack)
9. [System Architecture](#-system-architecture)
10. [Project Structure](#-project-structure)
11. [Database Architecture](#-database-architecture)
12. [Authentication and Security](#-authentication-and-security)
13. [Installation and Setup](#-installation-and-setup)
14. [Environment Configuration](#-environment-configuration)
15. [Database Migrations and Seeding](#-database-migrations-and-seeding)
16. [Running the Application](#-running-the-application)
17. [API Documentation](#-api-documentation)
18. [Testing and Quality Assurance](#-testing-and-quality-assurance)
19. [Development Roadmap](#-development-roadmap)
20. [Business Rules](#-business-rules)
21. [Future Enhancements](#-future-enhancements)
22. [Contributing](#-contributing)
23. [License](#-license)

---

## 📖 Project Overview

**DriveSaarthi** is a centralized driving school management system designed for **FirstGear Driving School, Pune**.

The platform aims to digitize and automate the daily operations of a driving school by connecting owners, administrative staff, instructors, students, and parents through role-specific dashboards.

Instead of managing admissions, enquiries, lesson schedules, vehicle assignments, payments, and licence-related information through disconnected spreadsheets, registers, and manual communication, DriveSaarthi provides a unified digital platform.

The system follows a role-based architecture where every user receives access to the information and operations relevant to their responsibilities.

### Core Philosophy

**One Platform. Every Role. Complete Driving School Management.**

DriveSaarthi focuses on:

- Centralized school administration.
- Efficient enquiry and admission management.
- Transparent instructor and student coordination.
- Conflict-free lesson scheduling.
- Vehicle and fleet management.
- Financial and payment tracking.
- Driving progress monitoring.
- Licence application and expiry tracking.
- Real-time operational visibility.

---

## 🏫 About FirstGear Driving School

The platform is designed around the operational requirements of FirstGear Driving School, Pune.

| Operational Resource | Capacity |
|---|---:|
| Cars | 12 |
| Scooters | 6 |
| Instructors | 10 |
| New learners per month | Approximately 120 |
| Total vehicles | 18 |
| User categories | 5 |

These operational figures provide the baseline for designing scheduling, resource allocation, admissions, and reporting functionality.

---

## ❗ Problem Statement

Traditional driving school management often involves several operational challenges:

1. Enquiries and admission records are maintained manually.
2. Student information is distributed across multiple registers.
3. Instructors and vehicles are assigned without centralized availability tracking.
4. Double bookings can occur due to scheduling conflicts.
5. Lesson attendance and progress are difficult to monitor.
6. Payment records and outstanding balances require manual reconciliation.
7. Parents have limited visibility into learner progress.
8. Driving licence application and expiry dates are difficult to track.
9. Owners lack a consolidated view of school performance.
10. Communication between students, instructors, and administrative staff is fragmented.

DriveSaarthi addresses these challenges through a centralized, role-based management platform.

---

## 🎯 Project Objectives

The primary objectives are:

- Build a centralized driving school management platform.
- Automate student enquiry and admission workflows.
- Provide dedicated dashboards for all user roles.
- Maintain accurate instructor and vehicle availability.
- Prevent overlapping lesson reservations at the database level.
- Track student attendance and driving progress.
- Maintain transparent fee, payment, and billing records.
- Simplify licence application and expiry tracking.
- Improve communication between students, instructors, staff, and owners.
- Provide management reports for informed decision-making.

---

## ✨ Key Features

### 1. Owner Dashboard

The owner dashboard provides centralized visibility into the overall operations of the driving school.

**Planned dashboard capabilities:**

- Total registered students.
- New admissions.
- Pending enquiries.
- Active and inactive learners.
- Available and assigned instructors.
- Vehicle availability.
- Daily and upcoming lesson bookings.
- Revenue and payment summaries.
- Outstanding student fees.
- Instructor performance.
- Vehicle maintenance status.
- Operational reports and analytics.
- Staff and instructor management.

### 2. Staff Dashboard

The staff dashboard focuses on administrative and day-to-day operations.

**Capabilities:**

- Manage student enquiries.
- Follow up with prospective learners.
- Register and update student records.
- Process admission information.
- Upload and manage student documents.
- Maintain course information.
- Coordinate instructor assignments.
- Manage lesson scheduling.
- Track payment records.
- Update student administrative information.
- Coordinate with the owner and instructors.

### 3. Instructor Dashboard

The instructor dashboard provides the tools needed to manage assigned lessons and student training.

**Planned capabilities:**

- View assigned students.
- View daily lesson schedules.
- Check upcoming bookings.
- Access learner information.
- Update lesson attendance.
- Record driving lesson progress.
- Submit practical training feedback.
- Track student performance.
- Report vehicle-related issues.
- Access assigned vehicle information.

### 4. Student Dashboard

The student dashboard acts as the learner's personal driving school portal.

**Planned capabilities:**

- View personal profile.
- Access admission details.
- View enrolled courses.
- Check course duration and fee details.
- View assigned instructor.
- View allocated vehicle information.
- Check upcoming driving lessons.
- View lesson booking history.
- Track attendance.
- Monitor practical driving progress.
- View simulator and theory training progress.
- Access payment history.
- Check outstanding fees.
- View uploaded documents.
- Track driving licence application status.
- Receive important notifications.

### 5. Parent Dashboard

The parent dashboard provides visibility into relevant student information.

**Planned capabilities:**

- View linked learner information.
- Monitor driving lesson schedules.
- Check attendance.
- Track training progress.
- View relevant fee and payment information.
- Receive important updates.

Access to student information must follow the configured parent-student relationship and authorization rules.

---

## 🔄 Core Business Workflows

### Enquiry to Admission

1. A prospective learner submits an enquiry.
2. Staff receives the enquiry.
3. Staff contacts the prospective learner.
4. Course information, fees, and available schedules are communicated.
5. The learner decides whether to proceed with admission.
6. Staff completes the admission process.
7. The student record is created or linked to the existing account.
8. The student receives access to their dashboard.

### Student Account Management

DriveSaarthi is designed to support both existing and newly admitted learners.

- Staff or owner can register students.
- Student records are associated with the appropriate school.
- Existing student accounts can be linked to their admission records.
- Students can access their dashboard using their registered login credentials.
- Student information is maintained centrally.
- Changes made by authorized staff are reflected in the student's portal.

### Lesson Booking

1. Student requests a lesson.
2. System checks instructor availability.
3. System checks vehicle availability.
4. Instructor shift and scheduling rules are validated.
5. The booking is created if all conditions are satisfied.
6. The student and relevant instructor can view the booking.
7. Booking changes and cancellations follow configured business rules.

### Lesson Progress Tracking

1. Instructor conducts the lesson.
2. Instructor updates attendance.
3. Instructor records lesson progress.
4. Practical training information is maintained.
5. Student dashboard displays the relevant progress.
6. Staff and owner can access authorized training information.

### Payment Management

1. Student receives course and fee information.
2. Applicable charges are recorded.
3. Payments are registered.
4. Payment history is maintained.
5. Outstanding balances are calculated.
6. Authorized users can view relevant financial information.

---

## 🛠 Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | Next.js 15 | Web application |
| Programming Language | TypeScript | Type-safe frontend |
| Styling | Tailwind CSS v4 | Responsive UI |
| Backend | FastAPI | REST API |
| Backend Language | Python | Business logic |
| ORM | SQLAlchemy 2.0 | Database operations |
| Migrations | Alembic | Database schema management |
| Validation | Pydantic v2 | Request and response validation |
| Database | PostgreSQL 16 | Relational data storage |
| Database Extension | btree_gist | Scheduling exclusion constraints |
| Authentication | JWT | Token-based authentication |
| Authorization | RBAC | Role-based access control |
| API Documentation | OpenAPI / Swagger | API exploration and testing |

### Why This Technology Stack?

**Next.js 15**

Provides a modern React-based frontend architecture with routing, rendering, and scalable application development.

**FastAPI**

Provides a high-performance Python backend with automatic API documentation, validation, and structured endpoint development.

**PostgreSQL 16**

Provides reliable relational data management and transactional consistency for student records, bookings, payments, and operational data.

**SQLAlchemy 2.0**

Provides structured database models and ORM-based database interactions.

**Alembic**

Maintains controlled database schema evolution through versioned migrations.

**Pydantic v2**

Provides validation and serialization for API requests and responses.

---

## 🏗 System Architecture

DriveSaarthi follows a frontend-backend-database architecture.

```mermaid
flowchart TD
    A[Users] --> B[Next.js 15 Frontend]

    B --> C[Authentication Layer]
    C --> D[FastAPI Backend]

    D --> E[API Routers]
    E --> F[Services and Business Logic]

    F --> G[SQLAlchemy ORM]
    G --> H[(PostgreSQL 16)]

    H --> I[Alembic Migrations]

    E --> J[Validation and Authorization]
    J --> K[Role-Based Access Control]

    B --> L[Role-Based Dashboards]
    L --> M[Owner]
    L --> N[Staff]
    L --> O[Instructor]
    L --> P[Student]
    L --> Q[Parent]
```

### Architecture Components

**Frontend Layer**

Responsible for:

- User interfaces.
- Login and registration.
- Role-specific dashboards.
- Forms and data visualization.
- API communication.
- Responsive layouts.

**Backend Layer**

Responsible for:

- Authentication.
- Authorization.
- Business rules.
- API endpoints.
- Request validation.
- Database operations.
- Operational workflows.

**Database Layer**

Responsible for:

- Persistent data storage.
- Relationships between entities.
- Data integrity.
- Transaction management.
- Scheduling conflict prevention.

---

## 📁 Project Structure

The repository is organized into separate frontend and backend applications.

```text
DriveSaarthi/
│
├── frontend/
│   ├── app/
│   ├── components/
│   ├── public/
│   ├── lib/
│   ├── package.json
│   └── ...
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── v1/
│   │   │       ├── auth.py
│   │   │       ├── bookings.py
│   │   │       ├── courses.py
│   │   │       ├── files.py
│   │   │       ├── instructors.py
│   │   │       ├── licences.py
│   │   │       ├── notifications.py
│   │   │       ├── payments.py
│   │   │       ├── progress.py
│   │   │       ├── reports.py
│   │   │       ├── schools.py
│   │   │       ├── students.py
│   │   │       └── vehicles.py
│   │   │
│   │   ├── main.py
│   │   ├── ...
│   │
│   ├── alembic/
│   │   └── versions/
│   │
│   ├── tests/
│   │   ├── test_auth_and_rbac.py
│   │   └── test_domain_workflows.py
│   │
│   └── requirements.txt
│
├── database/
│   └── seeds/
│       └── seed_phase1.py
│
├── docker-compose.yml
├── .env.example
└── README.md
```

*Note: This is a high-level architectural overview. Additional files and directories may exist in the repository.*

---

## 🗄 Database Architecture

DriveSaarthi uses PostgreSQL 16 as its primary relational database.

The database is designed to maintain relationships between schools, users, students, instructors, vehicles, bookings, payments, and training records.

### Core Database Entities

| Entity | Responsibility |
|---|---|
| Schools | Driving school information |
| User Profiles | User identity and roles |
| Students | Learner records |
| Instructors | Instructor profiles |
| Vehicles | Car and scooter information |
| Courses | Course definitions |
| Bookings | Lesson reservations |
| Progress | Training and lesson progress |
| Payments | Financial transactions |
| Licences | Licence application and expiry records |
| Notifications | User notifications |
| Files | Document management |

### Database Integrity

The platform uses PostgreSQL constraints and transactional database operations to maintain data consistency.

**Important database capability:**

`btree_gist` exclusion constraints are intended to prevent overlapping reservations for shared scheduling resources.

This provides database-level protection against double booking rather than relying exclusively on frontend validation.

### Database Migrations

Alembic manages database changes through version-controlled migration files.

Known initial migration files include:

- `0001_initial_schema.py`
- `0002_drop_school_optional_columns.py`

Additional migrations are used as the application evolves.

Always apply pending migrations before running a new application version.

---

## 🔐 Authentication and Security

DriveSaarthi uses token-based authentication and role-based authorization.

### Supported Roles

| Role | Access |
|---|---|
| Owner | Overall school management |
| Staff | Administrative operations |
| Instructor | Assigned training operations |
| Student | Personal learner dashboard |
| Parent | Authorized linked learner information |

### Security Features

- JWT-based authentication.
- Access and refresh token support.
- Role-based authorization.
- Protected API endpoints.
- Request validation using Pydantic.
- Database-level integrity constraints.
- School-level data isolation.
- Controlled file uploads.
- Environment-based configuration.
- Production-aware API documentation settings.

### Important Security Practices

- Never commit `.env` files.
- Never expose private signing keys or database credentials.
- Use strong production secrets.
- Validate permissions on the backend.
- Do not rely only on frontend route protection.
- Verify school ownership and resource access for sensitive operations.
- Use HTTPS in production.
- Keep development seed credentials out of production.

---

## 💻 Installation and Setup

### Prerequisites

Install the following before starting:

| Software | Requirement |
|---|---|
| Python | Compatible with backend dependencies |
| Node.js | Compatible with Next.js 15 |
| npm | Package management |
| PostgreSQL | Version 16 |
| Git | Version control |
| Docker | Optional database container management |

### Step 1: Clone the Repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd DriveSaarthi
```

Replace the repository URL with your actual Git repository URL.

### Step 2: Start PostgreSQL

If the repository's Docker Compose configuration provides the PostgreSQL service:

```bash
docker compose up -d
```

Alternatively, use an existing PostgreSQL 16 installation and configure its connection URL in the backend environment.

### Step 3: Configure the Backend

```powershell
cd backend

python -m venv .venv

.venv\Scripts\activate

pip install -r requirements.txt
```

### Step 4: Configure Environment Variables

Create the backend environment file using the repository's configuration template or the documented backend settings.

Configure the database connection and required authentication settings before starting the application.

### Step 5: Apply Database Migrations

```powershell
alembic upgrade head
```

### Step 6: Start the Backend

From the `backend` directory:

```powershell
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend:

`http://localhost:8000`

### Step 7: Configure and Start the Frontend

Open another terminal:

```powershell
cd frontend

npm install

npm run dev -- --port 3001
```

Frontend:

`http://localhost:3001`

---

## ⚙ Environment Configuration

The backend requires environment-based configuration.

At minimum, configure the database connection and the authentication settings required by the active backend configuration.

Example database configuration:

```env
DATABASE_URL=postgresql+psycopg://username:password@localhost:5432/drivesaarthi
```

Example authentication secret configuration, where applicable:

```env
JWT_SECRET_KEY=replace_with_a_secure_secret
```

Other configuration areas supported by the backend include:

- API prefix configuration.
- CORS allowed origins.
- JWT signing algorithms.
- Authentication provider/JWKS settings.
- Supabase integration settings, where enabled.
- Storage configuration.
- Upload size limits.
- Production and development settings.

**Important:** The exact environment variable names and required values must match the backend settings implementation. Refer to the actual environment template and settings module rather than copying example names blindly.

Never use the example credentials or secrets in production.

---

## 🌱 Database Migrations and Seeding

### Apply All Migrations

```powershell
cd backend
alembic upgrade head
```

### Check Current Migration

```powershell
alembic current
```

### View Migration History

```powershell
alembic history
```

### Generate a New Migration

```powershell
alembic revision --autogenerate -m "describe_database_change"
```

Review the generated migration before applying it.

### Apply Seed Data

For environments where the Phase 1 seed module is available:

```powershell
python -m app.db_seed
```

The seed process is intended for local development and testing.

Do not run development seed data against production without reviewing its behavior.

---

## 🌐 API Documentation

The backend provides REST API endpoints through FastAPI.

### Backend URLs

| Resource | URL |
|---|---|
| Backend | `http://localhost:8000` |
| Health Check | `/health` |
| Database Health | `/health/db` |
| API Base Prefix | `/api/v1` |
| Swagger Documentation | `/docs` |
| OpenAPI Schema | `/openapi.json` |

Swagger documentation is available when enabled by the active application configuration. Production environments may disable interactive documentation.

### API Modules

The backend includes API modules for:

- Authentication and authorization.
- Student management.
- Instructor management.
- Course management.
- Vehicle management.
- Lesson bookings.
- Training progress.
- Payments.
- Driving licences.
- Notifications.
- Reports.
- School management.
- File management.

For exact endpoint paths, request schemas, and response formats, use the generated Swagger documentation.

---

## 🧪 Testing and Quality Assurance

Testing is essential for ensuring that operational workflows remain reliable.

### Backend Tests

From the backend directory:

```powershell
pytest
```

Run individual test files:

```powershell
pytest tests/test_auth_and_rbac.py
```

```powershell
pytest tests/test_domain_workflows.py
```

### Important Testing Areas

**Authentication**

- Valid login.
- Invalid credentials.
- Token validation.
- Refresh token handling.
- Unauthorized access.

**Role-Based Access Control**

- Owner permissions.
- Staff permissions.
- Instructor permissions.
- Student permissions.
- Parent permissions.

**Business Workflows**

- Student creation and updates.
- Instructor assignments.
- Booking validation.
- Vehicle allocation.
- Payment handling.
- Training progress updates.

**Database Integrity**

- Migration consistency.
- Relationship validation.
- Duplicate booking prevention.
- Transaction consistency.
- School-level data isolation.

**Frontend Quality**

```powershell
cd frontend

npx tsc --noEmit
```

Production build:

```powershell
npm run build
```

---

## 🗺 Development Roadmap

DriveSaarthi is being developed in structured phases.

### Phase 1 — Foundation and Authentication

- [x] Frontend and backend project foundations.
- [x] FastAPI application foundation.
- [x] PostgreSQL and Alembic integration.
- [x] Initial database migrations.
- [x] Authentication and authorization foundation.
- [x] Role-specific application architecture.
- [ ] Complete end-to-end validation of every role dashboard.

### Phase 2 — School Operations and Student Management

- [x] Backend API foundations for students.
- [x] Backend API foundations for instructors.
- [x] Backend API foundations for courses.
- [ ] Complete enquiry management.
- [ ] Complete trial management.
- [ ] Complete student admission workflows.
- [ ] Document uploads and signature management.
- [ ] Complete instructor and vehicle management.
- [ ] End-to-end workflow validation.

### Phase 3 — Lesson Booking and Scheduling

- [x] Booking API foundation.
- [ ] Instructor shift validation.
- [ ] Vehicle availability validation.
- [ ] Database-level double-booking protection.
- [ ] Rescheduling workflow.
- [ ] Three-hour late-cancellation rule.
- [ ] Booking notifications.

### Phase 4 — Training and Financial Management

- [x] Progress API foundation.
- [x] Payment API foundation.
- [ ] Complete lesson progress tracking.
- [ ] Simulator and theory tracking.
- [ ] Itemized GST billing.
- [ ] Government fee tracking.
- [ ] Payment reconciliation.
- [ ] Instructor payment calculations.

### Phase 5 — Licence and Vehicle Management

- [x] Licence API foundation.
- [ ] Licence application tracking.
- [ ] Thirty-day driving test rule.
- [ ] Six-month expiry tracking.
- [ ] Automated reminders.
- [ ] Vehicle maintenance records.
- [ ] Vehicle servicing and care alerts.

### Phase 6 — Reporting and Analytics

- [x] Reports API foundation.
- [ ] Complete owner analytics dashboard.
- [ ] Revenue reports.
- [ ] Admission and enquiry reports.
- [ ] Instructor performance reports.
- [ ] Vehicle utilization reports.
- [ ] Student practice tests.
- [ ] Final operational reporting.

*Roadmap checkboxes indicate development foundations and planned completion milestones, not a guarantee that every related workflow is production-ready.*

---

## 📋 Important Business Rules

The application is designed around the following operational rules.

| Business Area | Rule |
|---|---|
| Student Management | Each learner must be associated with the appropriate school |
| Authentication | Users receive access according to their assigned role |
| Instructor Assignment | Instructor availability must be validated |
| Vehicle Assignment | Vehicle availability must be validated |
| Lesson Booking | Overlapping reservations must be prevented |
| Cancellation | A three-hour late-cancellation rule is planned |
| Licence Tracking | A 30-day test-related rule is planned |
| Licence Expiry | Six-month expiry tracking is planned |
| Payments | Financial transactions must be recorded accurately |
| Parent Access | Parent access must be limited to authorized linked students |
| Database Changes | Schema changes must be version-controlled through Alembic |

Business rules must be enforced by the backend and database wherever applicable, not merely through frontend validation.

---

## 🚀 Future Enhancements

Potential future improvements include:

- WhatsApp notifications for students and parents.
- SMS and email reminders.
- Online payment gateway integration.
- Digital admission forms.
- Automated receipt generation.
- Advanced driving performance analytics.
- Vehicle maintenance scheduling.
- Instructor attendance management.
- Student mobile application.
- Online driving theory examinations.
- Interactive operational reports.
- Automated licence-related notifications.
- Multi-branch driving school management.

These enhancements can be introduced incrementally without compromising the existing architecture.

---

## 🤝 Contributing

Contributions and improvements are welcome.

### Development Guidelines

1. Work on a separate feature branch.
2. Follow existing frontend and backend coding conventions.
3. Keep database changes inside Alembic migrations.
4. Validate permissions for every protected API.
5. Add tests for new business logic.
6. Run backend tests before submitting changes.
7. Run TypeScript checks and production builds.
8. Never commit credentials or environment files.
9. Document important architectural changes.

### Suggested Branch Naming

```text
feature/student-dashboard
feature/lesson-booking
feature/payment-management
feature/licence-tracking
bugfix/authentication
bugfix/database-migration
```

---

## 📌 Project Information

| Detail | Information |
|---|---|
| Project Name | DriveSaarthi |
| Organization | FirstGear Driving School |
| Location | Pune, Maharashtra, India |
| Project Type | Driving School Management System |
| Frontend | Next.js 15 |
| Backend | FastAPI |
| Database | PostgreSQL 16 |
| Architecture | Full-Stack Web Application |
| Development Status | Active Development |

---

## 📄 License

A license has not yet been specified for this repository.

Add an appropriate `LICENSE` file before distributing the project publicly.

---

## ❤️ Acknowledgements

DriveSaarthi is designed to simplify driving school operations by connecting learners, instructors, administrative staff, parents, and school owners through one centralized digital platform.

**DriveSaarthi — Making Driving School Management Smarter, Simpler, and More Connected.**

