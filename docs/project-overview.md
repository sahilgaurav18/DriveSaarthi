# DriveSaarthi — Project Overview

Management system for **FirstGear Driving School, Pune** (12 cars, 6 scooters, 10 instructors, ~120 new learners/month).

## Courses
- **Two-Wheeler (₹3,500):** 10 lessons × 30 min + road signs class
- **Car Learner (₹7,500):** 20 lessons × 45 min, home pick-up, theory, 4 simulator sessions
- **Car + Licence (₹10,500):** Car Learner + licence forms, RTO booking, school car on test day
- **Refresher (₹700):** per 1-hour lesson

## Enforced Backend Rules
- Lessons only between **6 AM and 8 PM**, within instructor shifts
- Zero double booking of an instructor or vehicle (PostgreSQL `btree_gist` exclusion constraint)
- Cancelling less than **3 hours** before start still counts as a consumed lesson
- Extra lessons cost **₹450**
- Driving test only **30+ days** after learner's licence issue date; LL expires after **6 months**
- Government fees separated from school fees; configurable **GST** rate in `school_settings`

## 6-Phase Delivery Plan
1. **Phase 1 (Complete):** Folder structure, database foundation, Alembic migration, JWT auth (5 roles), seeded accounts & role dashboards
2. **Phase 2:** Students, enquiries, trial lessons, documents & phone signature, instructors, vehicles, courses
3. **Phase 3:** Booking & schedule (PostgreSQL exclusion constraints, woman instructor & pick-up, rescheduling, 3-hour late cancel)
4. **Phase 4:** Lesson progress, simulator/theory sessions, itemized GST bills, cash/card/UPI/part payments, instructor pay
5. **Phase 5:** Licence tracking, reminders, vehicle services, fuel, insurance, fines & breakdowns
6. **Phase 6:** Owner reports dashboard & interactive RTO practice tests

