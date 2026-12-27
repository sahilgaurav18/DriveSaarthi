# 🚗 DriveSaarthi — FirstGear Driving School, Pune

### Smart Driving School Management & Operations Platform

> **One Platform. Every Role. Complete Driving School Management.**

DriveSaarthi is a centralized, full-stack driving school management system designed for **FirstGear Driving School, Pune, Maharashtra, India**.

It streamlines driving school operations, including student enquiries, admissions, instructor management, vehicle allocation, lesson scheduling, attendance, driving progress, payments, licence tracking, and administrative reporting.

The platform connects five user roles through dedicated dashboards: **Owner, Staff, Instructor, Student, and Parent**.

---

<p align="center">

![Project](https://img.shields.io/badge/Project-DriveSaarthi-blue)
![Status](https://img.shields.io/badge/Status-Active%20Development-orange)
![Frontend](https://img.shields.io/badge/Frontend-Next.js%2015-black)
![Backend](https://img.shields.io/badge/Backend-FastAPI-009688)
![Database](https://img.shields.io/badge/Database-PostgreSQL%2016-336791)
![Language](https://img.shields.io/badge/Languages-Python%20%7C%20TypeScript-blue)

</p>

---

# 📑 Table of Contents

1. [Project Overview](#-project-overview)
2. [About FirstGear Driving School](#-about-firstgear-driving-school)
3. [Problem Statement](#-problem-statement)
4. [Project Objectives](#-project-objectives)
5. [Key Features](#-key-features)
6. [User Roles and Dashboards](#-user-roles-and-dashboards)
7. [Core Business Workflows](#-core-business-workflows)
8. [Technology Stack](#-technology-stack)
9. [System Architecture](#-system-architecture)
10. [Project Directory Structure](#-project-directory-structure)
11. [Database Architecture](#-database-architecture)
12. [Authentication and Authorization](#-authentication-and-authorization)
13. [Prerequisites](#-prerequisites)
14. [Installation and Setup](#-installation-and-setup)
15. [Environment Configuration](#-environment-configuration)
16. [Database Migrations and Seed Data](#-database-migrations-and-seed-data)
17. [How to Run the Project](#-how-to-run-the-project)
18. [Sample Login Accounts](#-sample-login-accounts)
19. [API Documentation](#-api-documentation)
20. [Testing and Quality Assurance](#-testing-and-quality-assurance)
21. [Development Roadmap](#-development-roadmap)
22. [Important Business Rules](#-important-business-rules)
23. [Security Considerations](#-security-considerations)
24. [Future Enhancements](#-future-enhancements)
25. [Troubleshooting](#-troubleshooting)
26. [Contributing](#-contributing)
27. [Project Information](#-project-information)
28. [Acknowledgements](#-acknowledgements)

---

# 📖 1. Project Overview

**DriveSaarthi** is a smart driving school management platform developed to digitize and automate the complete operational workflow of a driving school.

Traditional driving schools often depend on manual registers, spreadsheets, phone calls, and disconnected systems to manage their daily activities.

DriveSaarthi brings these operations together into one centralized platform.

The application provides separate dashboards according to user roles, ensuring that each person can access the information and functionalities relevant to their responsibilities.

### Main Goals

- Centralized driving school management.
- Digital enquiry and admission processing.
- Efficient student and instructor management.
- Automated lesson scheduling.
- Prevention of instructor and vehicle double bookings.
- Real-time visibility into student training progress.
- Transparent fee and payment management.
- Driving licence application and expiry tracking.
- Better communication between students, instructors, staff, parents, and owners.
- Centralized reporting and operational analytics.

### Core Philosophy

**DriveSaarthi — Connecting Every Learner, Instructor, and Journey.**

---

# 🏫 2. About FirstGear Driving School

DriveSaarthi is designed around the operational requirements of FirstGear Driving School, Pune.

### School Operational Capacity

| Resource | Quantity |
|---|---:|
| Cars | 12 |
| Scooters | 6 |
| Total Vehicles | 18 |
| Driving Instructors | 10 |
| New Learners per Month | Approximately 120 |
| User Roles | 5 |

These figures provide the baseline for designing student capacity, vehicle utilization, instructor scheduling, and operational reporting.

---

# ❗ 3. Problem Statement

Managing a driving school manually creates several operational difficulties.

### Existing Challenges

1. Student enquiries are difficult to track consistently.
2. Admission records are maintained across multiple registers.
3. Student documents are not centrally organized.
4. Instructor assignments require manual coordination.
5. Vehicle availability is difficult to monitor.
6. Multiple students may request the same instructor or vehicle at overlapping times.
7. Lesson attendance and driving progress are difficult to track.
8. Payment history and outstanding fees require manual calculations.
9. Parents have limited visibility into learner progress.
10. Licence application and expiry dates can be missed.
11. Owners lack a consolidated view of business performance.
12. Communication between staff, students, and instructors is fragmented.

### Proposed Solution

DriveSaarthi provides a unified digital solution where all essential driving school activities are connected through centralized data and role-based dashboards.

---

# 🎯 4. Project Objectives

The project aims to:

- Develop a complete driving school management system.
- Digitize student registration and admission.
- Create separate dashboards for all five user roles.
- Maintain centralized student and instructor records.
- Manage cars, scooters, and vehicle availability.
- Prevent overlapping lesson bookings.
- Monitor practical and theoretical training progress.
- Maintain accurate payment and billing records.
- Track licence applications and expiry dates.
- Provide operational and financial reports.
- Improve communication and transparency.
- Build a scalable foundation for future multi-branch expansion.

---

# ✨ 5. Key Features

## 5.1 Centralized School Management

A centralized platform for managing school operations and maintaining consistent information across all user roles.

## 5.2 Enquiry Management

- Receive prospective student enquiries.
- Maintain enquiry records.
- Assign follow-up responsibilities.
- Track enquiry status.
- Communicate course and fee information.
- Convert interested enquiries into admissions.

## 5.3 Student Admission Management

- Register new learners.
- Maintain student profiles.
- Store personal and contact information.
- Upload required documents.
- Maintain course enrolment information.
- Link existing student accounts to admission records.
- Maintain admission status.

## 5.4 Instructor Management

- Maintain instructor profiles.
- Store contact information.
- Manage instructor availability.
- Assign students.
- Manage instructor shifts.
- Monitor lesson schedules.
- Track training activities.

## 5.5 Vehicle Management

- Register cars and scooters.
- Maintain vehicle details.
- Track vehicle availability.
- Allocate vehicles to instructors and lessons.
- Maintain servicing records.
- Monitor vehicle maintenance.

## 5.6 Course Management

- Create and maintain driving courses.
- Define course duration.
- Maintain course pricing.
- Define practical training sessions.
- Track theoretical training.
- Manage course enrolments.

## 5.7 Lesson Booking Management

- Create lesson bookings.
- Validate instructor availability.
- Validate vehicle availability.
- Check instructor shifts.
- Prevent overlapping reservations.
- Reschedule lessons.
- Process cancellations.
- Maintain booking history.

## 5.8 Training Progress Management

- Record practical driving lessons.
- Track student attendance.
- Maintain instructor feedback.
- Monitor driving skill development.
- Track simulator sessions.
- Track theory sessions.
- Maintain student training history.

## 5.9 Payment and Billing Management

- Maintain course fee details.
- Record payments.
- Track pending balances.
- Generate payment records.
- Maintain transaction history.
- Support itemized billing.
- Track applicable GST and government charges.
- Calculate instructor payment records.

## 5.10 Driving Licence Management

- Track licence application status.
- Maintain learner licence details.
- Record driving test information.
- Track expiry dates.
- Generate reminders.
- Maintain licence-related records.

## 5.11 Reporting and Analytics

- Student admission reports.
- Enquiry conversion reports.
- Instructor performance reports.
- Vehicle utilization reports.
- Lesson booking reports.
- Payment and revenue reports.
- Outstanding fee reports.
- Overall school performance summaries.

---

# 👥 6. User Roles and Dashboards

DriveSaarthi supports five primary user roles.

## 6.1 Owner Dashboard

The Owner Dashboard provides an overall view of driving school operations.

### Main Responsibilities

- Manage the entire driving school.
- Monitor total student registrations.
- View new admissions.
- Monitor pending enquiries.
- Manage staff and instructors.
- Manage vehicles and courses.
- Monitor lesson bookings.
- View financial summaries.
- Track outstanding payments.
- Monitor vehicle maintenance.
- View school performance analytics.
- Access administrative reports.
- Manage school settings and permissions.

### Dashboard Overview

The dashboard is intended to provide:

| Information | Purpose |
|---|---|
| Total Students | Overall learner count |
| Active Students | Currently enrolled learners |
| New Admissions | Recent registrations |
| Pending Enquiries | Prospective learners |
| Total Instructors | Instructor capacity |
| Available Vehicles | Fleet availability |
| Today's Lessons | Daily operational overview |
| Monthly Revenue | Financial monitoring |
| Outstanding Fees | Pending collections |
| Vehicle Maintenance | Fleet management |

## 6.2 Staff Dashboard

The Staff Dashboard handles administrative and operational activities.

### Main Responsibilities

- Manage student enquiries.
- Register new students.
- Update existing student information.
- Complete admission procedures.
- Upload documents.
- Manage course information.
- Coordinate instructors.
- Assist with lesson bookings.
- Maintain payment records.
- Update administrative information.
- Communicate with owners and instructors.

Staff updates should be reflected in the corresponding student records and authorized dashboards.

## 6.3 Instructor Dashboard

The Instructor Dashboard helps instructors manage their daily teaching responsibilities.

### Main Responsibilities

- View assigned students.
- View daily lesson schedules.
- Check upcoming lessons.
- View allocated vehicles.
- Update attendance.
- Record practical lesson progress.
- Submit student feedback.
- Monitor learner development.
- Report vehicle issues.
- Access relevant student training information.

## 6.4 Student Dashboard

The Student Dashboard provides learners with their personal driving school information.

### Main Responsibilities and Information

**Personal Information**
- Student profile.
- Registered contact information.
- Admission details.
- Course enrolment.

**Course Information**
- Enrolled course.
- Course duration.
- Course fee.
- Course completion status.

**Instructor and Vehicle**
- Assigned instructor.
- Allocated vehicle.
- Relevant instructor details.

**Lesson Management**
- Upcoming lessons.
- Booking history.
- Lesson attendance.
- Rescheduling information.

**Training Progress**
- Practical driving progress.
- Theory training progress.
- Simulator sessions.
- Instructor feedback.
- Course completion progress.

**Financial Information**
- Total course fee.
- Amount paid.
- Outstanding balance.
- Payment history.
- Receipts.

**Documents and Licence**
- Uploaded documents.
- Admission-related records.
- Licence application status.
- Licence expiry information.

## 6.5 Parent Dashboard

The Parent Dashboard provides authorized parents with visibility into relevant learner information.

### Main Responsibilities

- View linked student information.
- Monitor lesson schedules.
- Check attendance.
- Track driving progress.
- View relevant fee information.
- Access payment history where authorized.
- Receive important notifications.

Parent access must always be restricted to correctly linked student accounts.

---

# 🔄 7. Core Business Workflows

## 7.1 Enquiry to Admission Workflow

```mermaid
flowchart TD
    A[Prospective Student] --> B[Submit Enquiry]
    B --> C[Staff Receives Enquiry]
    C --> D[Contact Student]
    D --> E[Share Course and Fee Details]
    E --> F{Interested?}
    F -->|No| G[Maintain Enquiry Record]
    F -->|Yes| H[Start Admission]
    H --> I[Collect Student Information]
    I --> J[Upload Documents]
    J --> K[Create or Link Student Account]
    K --> L[Activate Student Dashboard]
```

## 7.2 Student Account Workflow

1. Owner or staff registers a student.
2. Student information is stored in the database.
3. The appropriate student account is created or linked.
4. The student can access the portal using registered credentials.
5. Staff can update admission and profile information.
6. Updated information is reflected in authorized student dashboard sections.

The account system should support existing admitted students without requiring invitation tokens when their accounts are properly linked.

## 7.3 Lesson Booking Workflow

```mermaid
flowchart TD
    A[Student Requests Lesson] --> B[Check Instructor Availability]
    B --> C[Check Instructor Shift]
    C --> D[Check Vehicle Availability]
    D --> E{All Conditions Valid?}
    E -->|No| F[Show Booking Conflict]
    E -->|Yes| G[Create Booking]
    G --> H[Save to PostgreSQL]
    H --> I[Update Student Schedule]
    H --> J[Update Instructor Schedule]
```

## 7.4 Training Progress Workflow

1. Instructor conducts the lesson.
2. Instructor records attendance.
3. Instructor updates the lesson progress.
4. Feedback is recorded.
5. Student training history is updated.
6. Authorized staff and owners can monitor progress.
7. The student dashboard displays relevant information.

## 7.5 Payment Workflow

1. Course fees are established.
2. Applicable charges are recorded.
3. Student makes a payment.
4. Payment transaction is registered.
5. Paid and outstanding balances are updated.
6. Authorized users can view payment history.

---

# 🛠 8. Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend Framework | Next.js 15 | Web application |
| Programming Language | TypeScript | Frontend development |
| Styling | Tailwind CSS v4 | Responsive interface |
| Backend Framework | FastAPI | REST API |
| Backend Language | Python | Server-side logic |
| ORM | SQLAlchemy 2.0 | Database interaction |
| Migrations | Alembic | Schema versioning |
| Validation | Pydantic v2 | Data validation |
| Database | PostgreSQL 16 | Relational storage |
| Extension | btree_gist | Scheduling constraints |
| Authentication | JWT | Token authentication |
| Authorization | RBAC | Role-based permissions |
| API Documentation | OpenAPI / Swagger | API exploration |
| Containerization | Docker Compose | Local services |

### Frontend

Next.js 15 provides the application structure, routing, reusable components, and user interfaces.

TypeScript provides type safety, while Tailwind CSS v4 supports responsive and consistent styling.

### Backend

FastAPI provides API endpoints and backend business logic.

SQLAlchemy handles database interactions, Pydantic validates data, and Alembic manages database schema changes.

### Database

PostgreSQL 16 provides relational data storage, transactions, constraints, and reliable scheduling operations.

---

# 🏗 9. System Architecture

DriveSaarthi follows a three-layer architecture.

```mermaid
flowchart TD
    A[Users] --> B[Next.js Frontend]

    B --> C[Role-Based Dashboards]

    C --> D[API Communication]

    D --> E[FastAPI Backend]

    E --> F[Authentication and RBAC]

    F --> G[API Routers]

    G --> H[Business Logic and Services]

    H --> I[SQLAlchemy ORM]

    I --> J[(PostgreSQL 16)]

    K[Alembic Migrations] --> J

    C --> L[Owner]
    C --> M[Staff]
    C --> N[Instructor]
    C --> O[Student]
    C --> P[Parent]
```

### Frontend Layer

Responsible for:

- User interfaces.
- Authentication screens.
- Role-based dashboards.
- Forms and tables.
- API communication.
- Data visualization.
- Responsive layouts.

### Backend Layer

Responsible for:

- Authentication.
- Authorization.
- Business logic.
- API endpoints.
- Request validation.
- Scheduling rules.
- Financial operations.
- Database communication.

### Database Layer

Responsible for:

- Persistent data storage.
- Relationships.
- Transaction consistency.
- Data integrity.
- Scheduling constraints.
- School-level data isolation.

---

# 📁 10. Project Directory Structure

The project follows a separate frontend and backend structure.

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
│   │   └── ...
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

*This represents the high-level structure; additional files and directories may exist.*

---

# 🗄 11. Database Architecture

DriveSaarthi uses PostgreSQL 16.

### Core Database Entities

| Entity | Description |
|---|---|
| Schools | School information |
| User Profiles | User accounts and roles |
| Students | Student information |
| Instructors | Instructor information |
| Vehicles | Car and scooter records |
| Courses | Driving courses |
| Bookings | Lesson reservations |
| Progress | Training progress |
| Payments | Payment transactions |
| Licences | Licence-related records |
| Notifications | User notifications |
| Files | Uploaded documents |

### Database Integrity

PostgreSQL provides:

- Primary key constraints.
- Foreign key relationships.
- Unique constraints.
- Check constraints.
- Transaction management.
- Indexing.
- Exclusion constraints.

### Double Booking Prevention

The `btree_gist` PostgreSQL extension supports exclusion constraints that can prevent overlapping reservations for shared scheduling resources.

This is important because frontend validation alone cannot reliably prevent two simultaneous booking requests from creating conflicting reservations.

The database must remain the final authority for scheduling integrity.

---

# 🔐 12. Authentication and Authorization

DriveSaarthi uses token-based authentication and role-based authorization.

### Supported Roles

| Role | Access Level |
|---|---|
| Owner | Complete authorized school administration |
| Staff | Administrative operations |
| Instructor | Assigned training and lesson operations |
| Student | Personal student information |
| Parent | Authorized linked student information |

### Authentication Capabilities

- JWT access tokens.
- Refresh token support.
- Login and logout.
- Protected routes.
- Role-based authorization.
- Backend permission checks.
- School-level data isolation.

Every protected backend operation must independently validate the authenticated user's permissions.

---

# 💻 13. Prerequisites

Before installing DriveSaarthi, ensure the following software is available.

| Software | Requirement |
|---|---|
| Python | Compatible with backend dependencies |
| Node.js | Compatible with Next.js 15 |
| npm | Node package manager |
| PostgreSQL | Version 16 |
| Git | Version control |
| Docker Desktop | Optional, for database containers |
| PowerShell | Windows command-line environment |

Verify installations:

```powershell
python --version
node --version
npm --version
git --version
docker --version
```

Check PostgreSQL availability if installed locally:

```powershell
psql --version
```

---

# ⚙ 14. Installation and Setup

Follow these instructions to install DriveSaarthi on Windows.

### Step 1: Clone the Repository

```powershell
git clone <YOUR_REPOSITORY_URL>

cd D:\DriveSaarthi
```

Replace `<YOUR_REPOSITORY_URL>` with the actual repository URL.

If the project is already available locally, simply open PowerShell in:

```powershell
cd D:\DriveSaarthi
```

### Step 2: Start PostgreSQL

If PostgreSQL is configured through Docker Compose:

```powershell
docker compose up -d
```

Verify running containers:

```powershell
docker compose ps
```

If using a separately installed PostgreSQL server, make sure it is running and accessible.

### Step 3: Set Up the Backend

Navigate to the backend:

```powershell
cd D:\DriveSaarthi\backend
```

Create a Python virtual environment:

```powershell
python -m venv .venv
```

Activate it:

```powershell
.venv\Scripts\activate
```

Install backend dependencies:

```powershell
pip install -r requirements.txt
```

### Step 4: Configure Backend Environment

Create the backend `.env` file according to the actual project configuration.

For example, if the repository uses a root `.env.example`:

```powershell
Copy-Item ..\.env.example .env
```

Edit the file and configure the database and authentication settings.

### Step 5: Apply Database Migrations

From the backend directory:

```powershell
alembic upgrade head
```

### Step 6: Load Development Seed Data

If the seed module is configured:

```powershell
python -m app.db_seed
```

This creates the sample school and role accounts for local development.

### Step 7: Start the Backend

```powershell
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

The backend should now be accessible at:

`http://localhost:8000`

### Step 8: Install Frontend Dependencies

Open another PowerShell terminal:

```powershell
cd D:\DriveSaarthi\frontend
```

Install packages:

```powershell
npm install
```

### Step 9: Start the Frontend

```powershell
npm run dev -- --port 3001
```

The frontend should now be accessible at:

`http://localhost:3001`

---

# ▶️ 15. Environment Configuration

DriveSaarthi requires environment-based configuration for database connections, authentication, and application settings.

### Backend Configuration

Example database configuration:

```env
DATABASE_URL=postgresql+psycopg://username:password@localhost:5432/drivesaarthi
```

Example JWT secret configuration, if required by the active authentication implementation:

```env
JWT_SECRET_KEY=replace_with_a_secure_secret
```

Additional configuration may include:

- Application environment.
- API prefix.
- CORS origins.
- JWT algorithm.
- Token expiration settings.
- Supabase authentication settings, where enabled.
- Storage configuration.
- File upload limits.
- Database connection settings.

### Frontend Configuration

Configure the frontend environment variables according to the actual frontend configuration.

For example, the backend API base URL may be:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

**Important:** The variable names shown are examples. Confirm the actual names used in the frontend and backend source code before configuring them. Never commit real credentials or secrets.

---

# 🗃 16. Database Migrations and Seed Data

Alembic manages database schema changes.

Run commands from the backend directory.

### Apply All Migrations

```powershell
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

Always review generated migrations before applying them.

### Load Development Seed Data

```powershell
python -m app.db_seed
```

Seed data should be used only in an appropriate development or test environment.

---

# 🚀 17. How to Run the Project

This section explains the exact commands required to run the complete DriveSaarthi application.

**Important:** Backend and frontend must run in separate PowerShell terminals.

## 17.1 Start PostgreSQL

Open PowerShell:

```powershell
cd D:\DriveSaarthi

docker compose up -d
```

Verify:

```powershell
docker compose ps
```

## 17.2 Run Backend — Terminal 1

Open the first PowerShell terminal.

Execute:

```powershell
cd D:\DriveSaarthi\backend
```

Activate the virtual environment:

```powershell
.venv\Scripts\activate
```

Start the FastAPI development server:

```powershell
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

<details>
<summary><strong>Backend server information</strong></summary>

- Framework: FastAPI
- Host: `127.0.0.1`
- Port: `8000`
- Development mode: Enabled
- Auto reload: Enabled

Backend URL:

http://localhost:8000

Swagger API documentation:

http://localhost:8000/docs

ReDoc documentation:

http://localhost:8000/redoc

</details>

Keep this terminal running.

## 17.3 Run Frontend — Terminal 2

Open a second PowerShell terminal.

Execute:

```powershell
cd D:\DriveSaarthi\frontend
```

Start the Next.js development server:

```powershell
npm run dev -- --port 3001
```

<details>
<summary><strong>Frontend server information</strong></summary>

- Framework: Next.js 15
- Port: `3001`
- Development mode: Enabled

Frontend URL:

http://localhost:3001

</details>

Keep this terminal running.

## 17.4 Access DriveSaarthi

Open your browser and visit:

| Application | URL |
|---|---|
| DriveSaarthi Frontend | http://localhost:3001 |
| Backend API | http://localhost:8000 |
| Swagger Documentation | http://localhost:8000/docs |
| ReDoc Documentation | http://localhost:8000/redoc |
| Backend Health Check | http://localhost:8000/health |
| Database Health Check | http://localhost:8000/health/db |

The health-check paths must be enabled in the running backend configuration.

## 17.5 Quick Start Commands

Once dependencies, environment variables, and database migrations are configured, use the following commands whenever you want to restart the application.

**Backend — First Terminal**

```powershell
cd D:\DriveSaarthi\backend

.venv\Scripts\activate

python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Frontend — Second Terminal**

```powershell
cd D:\DriveSaarthi\frontend

npm run dev -- --port 3001
```

**Database — Only when it is not already running**

```powershell
cd D:\DriveSaarthi

docker compose up -d
```

## 17.6 Stop the Application

To stop the backend:

```text
CTRL + C
```

To stop the frontend:

```text
CTRL + C
```

To stop the PostgreSQL Docker services:

```powershell
docker compose down
```

Note: `docker compose down` stops the containers but does not normally delete named database volumes. Do not use `-v` unless you intentionally want to delete the associated persistent data.

---

# 🔑 18. Sample Login Accounts

The Phase 1 development seed script is intended to create sample accounts for local testing.

Seed source:

`database/seeds/seed_phase1.py`

Seed command:

```powershell
python -m app.db_seed
```

### Development Sample Credentials

| Role | Email | Password |
|---|---|---|
| Owner | owner@firstgear.in | Owner@123 |
| Staff | staff@firstgear.in | Staff@123 |
| Instructor | instructor@firstgear.in | Instructor@123 |
| Student | student@firstgear.in | Student@123 |
| Parent | parent@firstgear.in | Parent@123 |

**Security Warning:** These are development-only sample credentials. Verify that the seed script creates these exact accounts and that the configured authentication provider supports these credentials. Never use them in production.

---

# 🌐 19. API Documentation

DriveSaarthi uses FastAPI to expose REST API endpoints.

### API Base URL

```text
http://localhost:8000/api/v1
```

### Available API Modules

| Module | Responsibility |
|---|---|
| Authentication | Login, registration, tokens |
| Students | Student records and management |
| Instructors | Instructor profiles and assignments |
| Courses | Course management |
| Vehicles | Vehicle records and availability |
| Bookings | Lesson reservations |
| Progress | Driving training records |
| Payments | Payment and billing operations |
| Licences | Licence tracking |
| Notifications | User notifications |
| Reports | Operational reporting |
| Schools | School information |
| Files | Document management |

### Interactive API Documentation

Swagger:

http://localhost:8000/docs

ReDoc:

http://localhost:8000/redoc

The generated API documentation provides available endpoints, request parameters, schemas, and response information.

---

# 🧪 20. Testing and Quality Assurance

Testing helps ensure the reliability and consistency of the application.

### Backend Testing

Navigate to the backend:

```powershell
cd D:\DriveSaarthi\backend
```

Activate the environment:

```powershell
.venv\Scripts\activate
```

Run the complete test suite:

```powershell
pytest
```

Run authentication and authorization tests:

```powershell
pytest tests/test_auth_and_rbac.py
```

Run domain workflow tests:

```powershell
pytest tests/test_domain_workflows.py
```

### Frontend TypeScript Check

```powershell
cd D:\DriveSaarthi\frontend

npx tsc --noEmit
```

### Frontend Production Build

```powershell
npm run build
```

### Important Testing Areas

- Login and authentication.
- JWT validation.
- Role-based permissions.
- Student registration.
- Admission workflows.
- Instructor assignments.
- Vehicle availability.
- Lesson scheduling.
- Double-booking prevention.
- Payment calculations.
- Student progress updates.
- Licence tracking.
- Parent-student access.
- Database migration consistency.
- Cross-role data synchronization.

---

# 🗺 21. Development Roadmap

DriveSaarthi is organized into six development phases.

## Phase 1 — Foundation and Authentication

- [x] Frontend and backend foundation.
- [x] PostgreSQL database integration.
- [x] Alembic migration foundation.
- [x] Authentication foundation.
- [x] Role-based architecture.
- [ ] Complete end-to-end dashboard validation.

## Phase 2 — Enquiries and School Operations

- [x] Student API foundation.
- [x] Instructor API foundation.
- [x] Course API foundation.
- [ ] Complete enquiry management.
- [ ] Trial management.
- [ ] Student admission workflows.
- [ ] Document upload and signature management.
- [ ] Complete instructor management.
- [ ] Complete vehicle management.
- [ ] End-to-end workflow testing.

## Phase 3 — Lesson Booking and Scheduling

- [x] Booking API foundation.
- [ ] Instructor shift validation.
- [ ] Vehicle availability validation.
- [ ] Database exclusion constraints.
- [ ] Rescheduling.
- [ ] Three-hour late-cancellation rule.
- [ ] Booking notifications.

## Phase 4 — Training and Financial Management

- [x] Progress API foundation.
- [x] Payment API foundation.
- [ ] Complete practical training tracking.
- [ ] Simulator and theory tracking.
- [ ] Itemized GST billing.
- [ ] Government fee management.
- [ ] Payment reconciliation.
- [ ] Instructor payment calculations.

## Phase 5 — Licence and Vehicle Management

- [x] Licence API foundation.
- [ ] Licence application tracking.
- [ ] Thirty-day test-related rule.
- [ ] Six-month expiry tracking.
- [ ] Automated reminders.
- [ ] Vehicle servicing records.
- [ ] Maintenance alerts.

## Phase 6 — Reporting and Analytics

- [x] Reports API foundation.
- [ ] Complete owner analytics.
- [ ] Admission reports.
- [ ] Revenue reports.
- [ ] Instructor performance reports.
- [ ] Vehicle utilization reports.
- [ ] Student practice tests.
- [ ] Final operational reporting.

*Checkboxes indicate development foundations and planned milestones. They do not independently establish production readiness.*

---

# 📋 22. Important Business Rules

| Area | Business Rule |
|---|---|
| Student Management | Students must belong to the appropriate school |
| User Authentication | Access must follow assigned roles |
| Admission | Existing student records should be reusable |
| Instructor Assignment | Instructor availability must be checked |
| Vehicle Assignment | Vehicle availability must be checked |
| Lesson Booking | Overlapping reservations must be prevented |
| Cancellation | Three-hour late-cancellation rule |
| Licence Testing | Thirty-day test-related rule |
| Licence Expiry | Six-month expiry tracking |
| Payments | All financial transactions must be recorded |
| Parent Access | Access restricted to linked students |
| Database | All schema changes managed through migrations |

Business rules should be enforced by backend services and database constraints rather than relying solely on frontend validation.

---

# 🛡 23. Security Considerations

DriveSaarthi is designed to follow secure application development practices.

### Security Measures

- JWT-based authentication.
- Access and refresh token management.
- Role-based access control.
- Backend authorization.
- School-level data isolation.
- Secure password handling.
- Request validation.
- Database integrity constraints.
- Protected document access.
- Environment variable management.
- Production HTTPS configuration.
- Controlled API access.

### Important Practices

1. Never upload `.env` files to GitHub.
2. Never expose database credentials.
3. Use strong production secrets.
4. Validate every protected backend endpoint.
5. Verify ownership before returning student or financial records.
6. Restrict parent access to authorized students.
7. Keep production and development data separate.
8. Back up the database regularly.

---

# 🚀 24. Future Enhancements

Potential future improvements include:

- WhatsApp notifications.
- SMS reminders.
- Email notifications.
- Online payment gateway.
- Automated receipt generation.
- Digital admission forms.
- Mobile application for students.
- Mobile application for instructors.
- Advanced performance analytics.
- Vehicle maintenance automation.
- Instructor attendance management.
- Online driving theory examinations.
- Automated licence reminders.
- Multi-branch school management.

---

# 🔧 25. Troubleshooting

### Problem 1: Backend Database Connection Failed

**Possible causes:**
- PostgreSQL is not running.
- Incorrect database URL.
- Database does not exist.
- Invalid credentials.

**Solution:**

```powershell
docker compose ps
```

Check the backend `.env` configuration and verify that PostgreSQL is accessible.

### Problem 2: Database Schema Is Out of Sync

Error:

```text
Database schema is out of sync with the running API version.
Please apply pending database migrations.
```

**Solution:**

```powershell
cd D:\DriveSaarthi\backend

.venv\Scripts\activate

alembic upgrade head
```

Restart the backend after successful migration.

### Problem 3: Python Module Not Found

**Solution:**

```powershell
cd D:\DriveSaarthi\backend

.venv\Scripts\activate

pip install -r requirements.txt
```

### Problem 4: Frontend Dependencies Missing

**Solution:**

```powershell
cd D:\DriveSaarthi\frontend

npm install
```

### Problem 5: Port Already in Use

If port 8000 or 3001 is already occupied, identify the process:

```powershell
netstat -ano | findstr :8000
```

For frontend:

```powershell
netstat -ano | findstr :3001
```

Stop the unwanted process only after confirming its PID and purpose.

### Problem 6: Frontend Cannot Connect to Backend

Check:

- Backend server is running.
- API URL is configured correctly.
- CORS origins include the frontend development URL.
- Backend API endpoints are accessible.
- Authentication configuration is correct.

### Problem 7: Login Not Working

Check:

- The account exists.
- Credentials are correct.
- The user is assigned the expected role.
- The account is properly linked to the student or staff record.
- The authentication provider is configured.
- The frontend and backend use compatible authentication flows.

---

# 🤝 26. Contributing

Contributions and improvements are welcome.

### Development Guidelines

1. Create a separate feature branch.
2. Follow existing code conventions.
3. Keep frontend and backend responsibilities separate.
4. Use Alembic for database changes.
5. Add tests for new business logic.
6. Validate role permissions.
7. Run backend tests.
8. Run TypeScript checks.
9. Verify production builds.
10. Never commit private credentials.

### Suggested Branch Names

```text
feature/student-dashboard
feature/lesson-booking
feature/payment-management
feature/licence-tracking
feature/instructor-management
bugfix/authentication
bugfix/database-migration
```

---

# 📌 27. Project Information

| Information | Details |
|---|---|
| Project Name | DriveSaarthi |
| Organization | FirstGear Driving School |
| Location | Pune, Maharashtra, India |
| Project Category | Driving School Management System |
| Application Type | Full-Stack Web Application |
| Frontend | Next.js 15 |
| Backend | FastAPI |
| Database | PostgreSQL 16 |
| ORM | SQLAlchemy 2.0 |
| Migration Tool | Alembic |
| Authentication | JWT / Role-Based Access Control |
| Development Status | Active Development |

---

# ❤️ 28. Acknowledgements

DriveSaarthi is built around the vision of making driving school management more organized, transparent, efficient, and accessible.

By bringing students, parents, instructors, administrative staff, and owners together through one centralized platform, DriveSaarthi aims to simplify everyday operations and improve the overall learner experience.

### DriveSaarthi

**Your Journey. Your Learning. Our Responsibility.**

*Making Driving School Management Smarter, Simpler, and More Connected.*  


             Made with love ❤️ — 6745
