"""Initial DriveSaarthi multi-tenant schema with Postgres RLS enabled.

Revision ID: 0001_initial_schema
Revises: None
Create Date: 2026-12-26
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001_initial_schema"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES_ORDERED: tuple[str, ...] = (
    "schools",
    "users",
    "courses",
    "instructors",
    "school_members",
    "students",
    "vehicles",
    "enrollments",
    "licence_applications",
    "notifications",
    "bookings",
    "invoices",
    "lesson_progress",
    "payments",
)


def upgrade() -> None:
    op.create_table(
        "schools",
        sa.Column('name', sa.String(length=200), nullable=False),
        sa.Column('slug', sa.String(length=120), nullable=False),
        sa.Column('registration_number', sa.String(length=100), nullable=True),
        sa.Column('rto_code', sa.String(length=40), nullable=True),
        sa.Column('email', sa.String(length=320), nullable=True),
        sa.Column('phone', sa.String(length=30), nullable=True),
        sa.Column('address', sa.Text(), nullable=True),
        sa.Column('city', sa.String(length=120), nullable=True),
        sa.Column('state', sa.String(length=120), nullable=True),
        sa.Column('pincode', sa.String(length=20), nullable=True),
        sa.Column('country', sa.String(length=80), nullable=False),
        sa.Column('logo_url', sa.String(length=500), nullable=True),
        sa.Column('operating_hours', sa.JSON(), nullable=True),
        sa.Column('settings', sa.JSON(), nullable=True),
        sa.Column('subscription_plan', sa.String(length=50), nullable=False),
        sa.Column('subscription_status', sa.String(length=30), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_schools'),
        sa.CheckConstraint("subscription_status IN ('trial', 'active', 'past_due', 'suspended', 'cancelled')", name='subscription_status_valid'),
    )
    op.create_index('ix_schools_is_active', 'schools', ['is_active'], unique=False)
    op.create_index('ix_schools_slug', 'schools', ['slug'], unique=True)

    op.create_table(
        "users",
        sa.Column('auth_user_id', sa.Uuid(), nullable=False),
        sa.Column('email', sa.String(length=320), nullable=False),
        sa.Column('full_name', sa.String(length=200), nullable=False),
        sa.Column('phone', sa.String(length=30), nullable=True),
        sa.Column('avatar_url', sa.String(length=500), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('is_super_admin', sa.Boolean(), nullable=False),
        sa.Column('last_login_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_users'),
    )
    op.create_index('ix_users_auth_user_id', 'users', ['auth_user_id'], unique=True)
    op.create_index('ix_users_email', 'users', ['email'], unique=True)

    op.create_table(
        "courses",
        sa.Column('name', sa.String(length=200), nullable=False),
        sa.Column('code', sa.String(length=50), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('vehicle_category', sa.String(length=40), nullable=False),
        sa.Column('duration_days', sa.Integer(), nullable=False),
        sa.Column('total_lessons', sa.Integer(), nullable=False),
        sa.Column('lesson_duration_minutes', sa.Integer(), nullable=False),
        sa.Column('base_fee', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('includes_licence_assistance', sa.Boolean(), nullable=False),
        sa.Column('syllabus', sa.JSON(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('school_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_courses'),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], name='fk_courses_school_id_schools', ondelete='CASCADE'),
        sa.UniqueConstraint('school_id', 'code', name='uq_courses_school_code'),
        sa.CheckConstraint('base_fee >= 0', name='base_fee_non_negative'),
        sa.CheckConstraint('duration_days > 0', name='duration_days_positive'),
        sa.CheckConstraint('lesson_duration_minutes > 0', name='lesson_duration_positive'),
        sa.CheckConstraint('total_lessons > 0', name='total_lessons_positive'),
        sa.CheckConstraint("vehicle_category IN ('two_wheeler', 'three_wheeler', 'four_wheeler', 'commercial', 'refresher', 'custom')", name='vehicle_category_valid'),
    )
    op.create_index('ix_courses_school_active', 'courses', ['school_id', 'is_active'], unique=False)
    op.create_index('ix_courses_school_id', 'courses', ['school_id'], unique=False)

    op.create_table(
        "instructors",
        sa.Column('user_id', sa.Uuid(), nullable=True),
        sa.Column('employee_code', sa.String(length=50), nullable=False),
        sa.Column('full_name', sa.String(length=200), nullable=False),
        sa.Column('email', sa.String(length=320), nullable=True),
        sa.Column('phone', sa.String(length=30), nullable=False),
        sa.Column('licence_number', sa.String(length=80), nullable=False),
        sa.Column('licence_expiry', sa.Date(), nullable=True),
        sa.Column('specializations', sa.JSON(), nullable=True),
        sa.Column('hourly_rate', sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column('max_daily_lessons', sa.Integer(), nullable=False),
        sa.Column('working_hours', sa.JSON(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('school_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_instructors'),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], name='fk_instructors_school_id_schools', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name='fk_instructors_user_id_users', ondelete='SET NULL'),
        sa.UniqueConstraint('school_id', 'employee_code', name='uq_instructors_school_employee_code'),
        sa.UniqueConstraint('school_id', 'user_id', name='uq_instructors_school_user'),
        sa.CheckConstraint('hourly_rate >= 0', name='hourly_rate_non_negative'),
        sa.CheckConstraint('max_daily_lessons > 0', name='max_daily_lessons_positive'),
    )
    op.create_index('ix_instructors_school_active', 'instructors', ['school_id', 'is_active'], unique=False)
    op.create_index('ix_instructors_school_id', 'instructors', ['school_id'], unique=False)
    op.create_index('ix_instructors_user_id', 'instructors', ['user_id'], unique=False)

    op.create_table(
        "school_members",
        sa.Column('school_id', sa.Uuid(), nullable=False),
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('role', sa.String(length=30), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('joined_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('invited_by_id', sa.Uuid(), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_school_members'),
        sa.ForeignKeyConstraint(['invited_by_id'], ['users.id'], name='fk_school_members_invited_by_id_users', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], name='fk_school_members_school_id_schools', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name='fk_school_members_user_id_users', ondelete='CASCADE'),
        sa.UniqueConstraint('school_id', 'user_id', name='uq_school_members_school_user'),
        sa.CheckConstraint("role IN ('super_admin', 'school_owner', 'staff', 'instructor', 'student')", name='member_role_valid'),
    )
    op.create_index('ix_school_members_school_id', 'school_members', ['school_id'], unique=False)
    op.create_index('ix_school_members_school_role', 'school_members', ['school_id', 'role'], unique=False)
    op.create_index('ix_school_members_user_id', 'school_members', ['user_id'], unique=False)

    op.create_table(
        "students",
        sa.Column('user_id', sa.Uuid(), nullable=True),
        sa.Column('admission_number', sa.String(length=50), nullable=False),
        sa.Column('full_name', sa.String(length=200), nullable=False),
        sa.Column('email', sa.String(length=320), nullable=True),
        sa.Column('phone', sa.String(length=30), nullable=False),
        sa.Column('date_of_birth', sa.Date(), nullable=True),
        sa.Column('gender', sa.String(length=30), nullable=True),
        sa.Column('blood_group', sa.String(length=10), nullable=True),
        sa.Column('guardian_name', sa.String(length=200), nullable=True),
        sa.Column('emergency_contact_name', sa.String(length=200), nullable=True),
        sa.Column('emergency_contact_phone', sa.String(length=30), nullable=True),
        sa.Column('address', sa.Text(), nullable=True),
        sa.Column('city', sa.String(length=120), nullable=True),
        sa.Column('state', sa.String(length=120), nullable=True),
        sa.Column('pincode', sa.String(length=20), nullable=True),
        sa.Column('id_proof_type', sa.String(length=50), nullable=True),
        sa.Column('id_proof_number', sa.String(length=100), nullable=True),
        sa.Column('id_proof_document_path', sa.String(length=500), nullable=True),
        sa.Column('photo_path', sa.String(length=500), nullable=True),
        sa.Column('admission_date', sa.Date(), nullable=False),
        sa.Column('status', sa.String(length=30), nullable=False),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('school_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_students'),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], name='fk_students_school_id_schools', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name='fk_students_user_id_users', ondelete='SET NULL'),
        sa.UniqueConstraint('school_id', 'admission_number', name='uq_students_school_admission_no'),
        sa.CheckConstraint("status IN ('inquiry', 'active', 'on_hold', 'completed', 'dropped')", name='status_valid'),
    )
    op.create_index('ix_students_school_id', 'students', ['school_id'], unique=False)
    op.create_index('ix_students_school_phone', 'students', ['school_id', 'phone'], unique=False)
    op.create_index('ix_students_school_status', 'students', ['school_id', 'status'], unique=False)
    op.create_index('ix_students_user_id', 'students', ['user_id'], unique=False)

    op.create_table(
        "vehicles",
        sa.Column('registration_number', sa.String(length=40), nullable=False),
        sa.Column('make', sa.String(length=80), nullable=False),
        sa.Column('model', sa.String(length=80), nullable=False),
        sa.Column('year', sa.Integer(), nullable=True),
        sa.Column('vehicle_type', sa.String(length=40), nullable=False),
        sa.Column('transmission', sa.String(length=30), nullable=False),
        sa.Column('fuel_type', sa.String(length=40), nullable=True),
        sa.Column('dual_control', sa.Boolean(), nullable=False),
        sa.Column('color', sa.String(length=40), nullable=True),
        sa.Column('insurance_number', sa.String(length=100), nullable=True),
        sa.Column('insurance_expiry', sa.Date(), nullable=True),
        sa.Column('puc_expiry', sa.Date(), nullable=True),
        sa.Column('fitness_expiry', sa.Date(), nullable=True),
        sa.Column('last_service_date', sa.Date(), nullable=True),
        sa.Column('odometer_km', sa.Integer(), nullable=False),
        sa.Column('next_service_due_km', sa.Integer(), nullable=True),
        sa.Column('status', sa.String(length=30), nullable=False),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('school_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_vehicles'),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], name='fk_vehicles_school_id_schools', ondelete='CASCADE'),
        sa.UniqueConstraint('school_id', 'registration_number', name='uq_vehicles_school_registration'),
        sa.CheckConstraint('odometer_km >= 0', name='odometer_non_negative'),
        sa.CheckConstraint("status IN ('active', 'maintenance', 'inactive')", name='status_valid'),
        sa.CheckConstraint("transmission IN ('manual', 'automatic', 'electric')", name='transmission_valid'),
        sa.CheckConstraint("vehicle_type IN ('two_wheeler', 'three_wheeler', 'four_wheeler', 'commercial', 'refresher', 'custom')", name='vehicle_type_valid'),
    )
    op.create_index('ix_vehicles_fitness_expiry', 'vehicles', ['fitness_expiry'], unique=False)
    op.create_index('ix_vehicles_insurance_expiry', 'vehicles', ['insurance_expiry'], unique=False)
    op.create_index('ix_vehicles_puc_expiry', 'vehicles', ['puc_expiry'], unique=False)
    op.create_index('ix_vehicles_school_id', 'vehicles', ['school_id'], unique=False)
    op.create_index('ix_vehicles_school_status', 'vehicles', ['school_id', 'status'], unique=False)

    op.create_table(
        "enrollments",
        sa.Column('student_id', sa.Uuid(), nullable=False),
        sa.Column('course_id', sa.Uuid(), nullable=False),
        sa.Column('assigned_instructor_id', sa.Uuid(), nullable=True),
        sa.Column('enrolled_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('start_date', sa.Date(), nullable=True),
        sa.Column('target_completion_date', sa.Date(), nullable=True),
        sa.Column('agreed_fee', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('discount_amount', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('completed_lessons', sa.Integer(), nullable=False),
        sa.Column('status', sa.String(length=30), nullable=False),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('school_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_enrollments'),
        sa.ForeignKeyConstraint(['assigned_instructor_id'], ['instructors.id'], name='fk_enrollments_assigned_instructor_id_instructors', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['course_id'], ['courses.id'], name='fk_enrollments_course_id_courses', ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], name='fk_enrollments_school_id_schools', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['student_id'], ['students.id'], name='fk_enrollments_student_id_students', ondelete='CASCADE'),
        sa.CheckConstraint('agreed_fee >= 0', name='agreed_fee_non_negative'),
        sa.CheckConstraint('completed_lessons >= 0', name='completed_lessons_non_negative'),
        sa.CheckConstraint('discount_amount >= 0', name='discount_non_negative'),
        sa.CheckConstraint("status IN ('active', 'paused', 'completed', 'cancelled')", name='status_valid'),
    )
    op.create_index('ix_enrollments_assigned_instructor_id', 'enrollments', ['assigned_instructor_id'], unique=False)
    op.create_index('ix_enrollments_course_id', 'enrollments', ['course_id'], unique=False)
    op.create_index('ix_enrollments_school_id', 'enrollments', ['school_id'], unique=False)
    op.create_index('ix_enrollments_school_status', 'enrollments', ['school_id', 'status'], unique=False)
    op.create_index('ix_enrollments_school_student', 'enrollments', ['school_id', 'student_id'], unique=False)
    op.create_index('ix_enrollments_student_id', 'enrollments', ['student_id'], unique=False)

    op.create_table(
        "licence_applications",
        sa.Column('student_id', sa.Uuid(), nullable=False),
        sa.Column('licence_type', sa.String(length=30), nullable=False),
        sa.Column('vehicle_class', sa.String(length=40), nullable=False),
        sa.Column('application_number', sa.String(length=100), nullable=True),
        sa.Column('rto_office', sa.String(length=150), nullable=True),
        sa.Column('application_date', sa.Date(), nullable=True),
        sa.Column('slot_date', sa.Date(), nullable=True),
        sa.Column('test_date', sa.Date(), nullable=True),
        sa.Column('test_result', sa.String(length=30), nullable=False),
        sa.Column('licence_number', sa.String(length=100), nullable=True),
        sa.Column('issue_date', sa.Date(), nullable=True),
        sa.Column('expiry_date', sa.Date(), nullable=True),
        sa.Column('status', sa.String(length=30), nullable=False),
        sa.Column('document_paths', sa.JSON(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('school_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_licence_applications'),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], name='fk_licence_applications_school_id_schools', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['student_id'], ['students.id'], name='fk_licence_applications_student_id_students', ondelete='CASCADE'),
        sa.CheckConstraint("licence_type IN ('learner', 'permanent', 'renewal', 'duplicate', 'endorsement')", name='licence_type_valid'),
        sa.CheckConstraint("status IN ('draft', 'submitted', 'under_review', 'slot_booked', 'test_scheduled', 'passed', 'failed', 'issued', 'rejected', 'expired')", name='status_valid'),
        sa.CheckConstraint("test_result IN ('pending', 'passed', 'failed', 'absent')", name='test_result_valid'),
    )
    op.create_index('ix_licence_applications_application_number', 'licence_applications', ['application_number'], unique=False)
    op.create_index('ix_licence_applications_licence_number', 'licence_applications', ['licence_number'], unique=False)
    op.create_index('ix_licence_applications_school_id', 'licence_applications', ['school_id'], unique=False)
    op.create_index('ix_licence_applications_student_id', 'licence_applications', ['student_id'], unique=False)
    op.create_index('ix_licence_apps_expiry', 'licence_applications', ['expiry_date'], unique=False)
    op.create_index('ix_licence_apps_school_status', 'licence_applications', ['school_id', 'status'], unique=False)
    op.create_index('ix_licence_apps_school_student', 'licence_applications', ['school_id', 'student_id'], unique=False)

    op.create_table(
        "notifications",
        sa.Column('recipient_user_id', sa.Uuid(), nullable=True),
        sa.Column('student_id', sa.Uuid(), nullable=True),
        sa.Column('channel', sa.String(length=30), nullable=False),
        sa.Column('category', sa.String(length=40), nullable=False),
        sa.Column('title', sa.String(length=200), nullable=False),
        sa.Column('message', sa.Text(), nullable=False),
        sa.Column('metadata_json', sa.JSON(), nullable=True),
        sa.Column('status', sa.String(length=30), nullable=False),
        sa.Column('scheduled_for', sa.DateTime(timezone=True), nullable=True),
        sa.Column('sent_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('read_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('school_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_notifications'),
        sa.ForeignKeyConstraint(['recipient_user_id'], ['users.id'], name='fk_notifications_recipient_user_id_users', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], name='fk_notifications_school_id_schools', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['student_id'], ['students.id'], name='fk_notifications_student_id_students', ondelete='CASCADE'),
        sa.CheckConstraint("category IN ('booking_reminder', 'payment_due', 'licence_update', 'document_expiry', 'progress_update', 'general')", name='category_valid'),
        sa.CheckConstraint("channel IN ('in_app', 'email', 'sms', 'whatsapp')", name='channel_valid'),
        sa.CheckConstraint("status IN ('pending', 'scheduled', 'sent', 'failed', 'read')", name='status_valid'),
    )
    op.create_index('ix_notifications_recipient_status', 'notifications', ['recipient_user_id', 'status'], unique=False)
    op.create_index('ix_notifications_recipient_user_id', 'notifications', ['recipient_user_id'], unique=False)
    op.create_index('ix_notifications_school_id', 'notifications', ['school_id'], unique=False)
    op.create_index('ix_notifications_school_status', 'notifications', ['school_id', 'status'], unique=False)
    op.create_index('ix_notifications_student_id', 'notifications', ['student_id'], unique=False)

    op.create_table(
        "bookings",
        sa.Column('student_id', sa.Uuid(), nullable=False),
        sa.Column('enrollment_id', sa.Uuid(), nullable=True),
        sa.Column('instructor_id', sa.Uuid(), nullable=False),
        sa.Column('vehicle_id', sa.Uuid(), nullable=True),
        sa.Column('lesson_number', sa.Integer(), nullable=True),
        sa.Column('scheduled_start', sa.DateTime(timezone=True), nullable=False),
        sa.Column('scheduled_end', sa.DateTime(timezone=True), nullable=False),
        sa.Column('pickup_location', sa.String(length=300), nullable=True),
        sa.Column('status', sa.String(length=30), nullable=False),
        sa.Column('cancellation_reason', sa.Text(), nullable=True),
        sa.Column('cancelled_by_id', sa.Uuid(), nullable=True),
        sa.Column('instructor_notes', sa.Text(), nullable=True),
        sa.Column('student_feedback', sa.Text(), nullable=True),
        sa.Column('rating', sa.Integer(), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('school_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_bookings'),
        sa.ForeignKeyConstraint(['cancelled_by_id'], ['users.id'], name='fk_bookings_cancelled_by_id_users', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['enrollment_id'], ['enrollments.id'], name='fk_bookings_enrollment_id_enrollments', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['instructor_id'], ['instructors.id'], name='fk_bookings_instructor_id_instructors', ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], name='fk_bookings_school_id_schools', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['student_id'], ['students.id'], name='fk_bookings_student_id_students', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['vehicle_id'], ['vehicles.id'], name='fk_bookings_vehicle_id_vehicles', ondelete='SET NULL'),
        sa.CheckConstraint('scheduled_end > scheduled_start', name='end_after_start'),
        sa.CheckConstraint('rating IS NULL OR (rating >= 1 AND rating <= 5)', name='rating_range'),
        sa.CheckConstraint("status IN ('scheduled', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show')", name='status_valid'),
    )
    op.create_index('ix_bookings_enrollment_id', 'bookings', ['enrollment_id'], unique=False)
    op.create_index('ix_bookings_instructor_id', 'bookings', ['instructor_id'], unique=False)
    op.create_index('ix_bookings_instructor_window', 'bookings', ['instructor_id', 'scheduled_start', 'scheduled_end'], unique=False)
    op.create_index('ix_bookings_school_id', 'bookings', ['school_id'], unique=False)
    op.create_index('ix_bookings_school_start', 'bookings', ['school_id', 'scheduled_start'], unique=False)
    op.create_index('ix_bookings_school_status', 'bookings', ['school_id', 'status'], unique=False)
    op.create_index('ix_bookings_student_id', 'bookings', ['student_id'], unique=False)
    op.create_index('ix_bookings_student_window', 'bookings', ['student_id', 'scheduled_start', 'scheduled_end'], unique=False)
    op.create_index('ix_bookings_vehicle_id', 'bookings', ['vehicle_id'], unique=False)
    op.create_index('ix_bookings_vehicle_window', 'bookings', ['vehicle_id', 'scheduled_start', 'scheduled_end'], unique=False)

    op.create_table(
        "invoices",
        sa.Column('student_id', sa.Uuid(), nullable=False),
        sa.Column('enrollment_id', sa.Uuid(), nullable=True),
        sa.Column('invoice_number', sa.String(length=60), nullable=False),
        sa.Column('subtotal', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('discount_amount', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('tax_amount', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('total_amount', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('amount_paid', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('balance_due', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('due_date', sa.Date(), nullable=True),
        sa.Column('status', sa.String(length=30), nullable=False),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('school_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_invoices'),
        sa.ForeignKeyConstraint(['enrollment_id'], ['enrollments.id'], name='fk_invoices_enrollment_id_enrollments', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], name='fk_invoices_school_id_schools', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['student_id'], ['students.id'], name='fk_invoices_student_id_students', ondelete='RESTRICT'),
        sa.UniqueConstraint('school_id', 'invoice_number', name='uq_invoices_school_invoice_number'),
        sa.CheckConstraint('amount_paid >= 0', name='amount_paid_non_negative'),
        sa.CheckConstraint('balance_due >= 0', name='balance_due_non_negative'),
        sa.CheckConstraint('discount_amount >= 0', name='discount_non_negative'),
        sa.CheckConstraint("status IN ('draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled')", name='status_valid'),
        sa.CheckConstraint('subtotal >= 0', name='subtotal_non_negative'),
        sa.CheckConstraint('tax_amount >= 0', name='tax_non_negative'),
        sa.CheckConstraint('total_amount >= 0', name='total_non_negative'),
    )
    op.create_index('ix_invoices_enrollment_id', 'invoices', ['enrollment_id'], unique=False)
    op.create_index('ix_invoices_school_due_date', 'invoices', ['school_id', 'due_date'], unique=False)
    op.create_index('ix_invoices_school_id', 'invoices', ['school_id'], unique=False)
    op.create_index('ix_invoices_school_status', 'invoices', ['school_id', 'status'], unique=False)
    op.create_index('ix_invoices_student_id', 'invoices', ['student_id'], unique=False)

    op.create_table(
        "lesson_progress",
        sa.Column('student_id', sa.Uuid(), nullable=False),
        sa.Column('enrollment_id', sa.Uuid(), nullable=True),
        sa.Column('booking_id', sa.Uuid(), nullable=True),
        sa.Column('instructor_id', sa.Uuid(), nullable=True),
        sa.Column('skill_area', sa.String(length=120), nullable=False),
        sa.Column('score', sa.Integer(), nullable=False),
        sa.Column('status', sa.String(length=30), nullable=False),
        sa.Column('strengths', sa.Text(), nullable=True),
        sa.Column('areas_to_improve', sa.Text(), nullable=True),
        sa.Column('instructor_remarks', sa.Text(), nullable=True),
        sa.Column('evaluated_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('school_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_lesson_progress'),
        sa.ForeignKeyConstraint(['booking_id'], ['bookings.id'], name='fk_lesson_progress_booking_id_bookings', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['enrollment_id'], ['enrollments.id'], name='fk_lesson_progress_enrollment_id_enrollments', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['instructor_id'], ['instructors.id'], name='fk_lesson_progress_instructor_id_instructors', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], name='fk_lesson_progress_school_id_schools', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['student_id'], ['students.id'], name='fk_lesson_progress_student_id_students', ondelete='CASCADE'),
        sa.CheckConstraint('score >= 0 AND score <= 100', name='score_range'),
        sa.CheckConstraint("status IN ('not_started', 'practicing', 'competent', 'mastered')", name='status_valid'),
    )
    op.create_index('ix_lesson_progress_booking_id', 'lesson_progress', ['booking_id'], unique=False)
    op.create_index('ix_lesson_progress_enrollment_id', 'lesson_progress', ['enrollment_id'], unique=False)
    op.create_index('ix_lesson_progress_instructor_id', 'lesson_progress', ['instructor_id'], unique=False)
    op.create_index('ix_lesson_progress_school_id', 'lesson_progress', ['school_id'], unique=False)
    op.create_index('ix_lesson_progress_school_student', 'lesson_progress', ['school_id', 'student_id'], unique=False)
    op.create_index('ix_lesson_progress_student_id', 'lesson_progress', ['student_id'], unique=False)

    op.create_table(
        "payments",
        sa.Column('student_id', sa.Uuid(), nullable=False),
        sa.Column('invoice_id', sa.Uuid(), nullable=True),
        sa.Column('receipt_number', sa.String(length=60), nullable=False),
        sa.Column('amount', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('currency', sa.String(length=10), nullable=False),
        sa.Column('method', sa.String(length=30), nullable=False),
        sa.Column('status', sa.String(length=30), nullable=False),
        sa.Column('transaction_reference', sa.String(length=150), nullable=True),
        sa.Column('paid_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('recorded_by_id', sa.Uuid(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('school_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_payments'),
        sa.ForeignKeyConstraint(['invoice_id'], ['invoices.id'], name='fk_payments_invoice_id_invoices', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['recorded_by_id'], ['users.id'], name='fk_payments_recorded_by_id_users', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], name='fk_payments_school_id_schools', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['student_id'], ['students.id'], name='fk_payments_student_id_students', ondelete='RESTRICT'),
        sa.UniqueConstraint('school_id', 'receipt_number', name='uq_payments_school_receipt_number'),
        sa.CheckConstraint('amount > 0', name='amount_positive'),
        sa.CheckConstraint("method IN ('cash', 'upi', 'card', 'bank_transfer', 'cheque', 'online')", name='method_valid'),
        sa.CheckConstraint("status IN ('pending', 'completed', 'failed', 'refunded')", name='status_valid'),
    )
    op.create_index('ix_payments_invoice_id', 'payments', ['invoice_id'], unique=False)
    op.create_index('ix_payments_school_id', 'payments', ['school_id'], unique=False)
    op.create_index('ix_payments_school_paid_at', 'payments', ['school_id', 'paid_at'], unique=False)
    op.create_index('ix_payments_school_status', 'payments', ['school_id', 'status'], unique=False)
    op.create_index('ix_payments_student_id', 'payments', ['student_id'], unique=False)

    bind = op.get_bind()
    # Enable Row Level Security on PostgreSQL/Supabase (deny-by-default for PostgREST roles).
    if bind.dialect.name == "postgresql":
        for table_name in TABLES_ORDERED:
            op.execute(sa.text(f'ALTER TABLE "{table_name}" ENABLE ROW LEVEL SECURITY'))


def downgrade() -> None:
    for table_name in reversed(TABLES_ORDERED):
        op.drop_table(table_name)
