"""Centralized SQLAlchemy model registry for Alembic autogenerate & app imports."""

from app.models.base import Base
from app.models.booking import Booking
from app.models.course import Course
from app.models.enquiry import Enquiry, EnquiryNote
from app.models.expense import Expense
from app.models.instructor import Instructor
from app.models.invitation import StudentInvitation
from app.models.licence import LicenceApplication
from app.models.maintenance import MaintenanceRecord
from app.models.notification import Notification
from app.models.owner import Owner
from app.models.payment import Invoice, Payment
from app.models.payment_adjustment import PaymentAdjustment
from app.models.progress import LessonProgress
from app.models.school import School, SchoolMember
from app.models.student import Enrollment, Student
from app.models.user import User
from app.models.vehicle import Vehicle

__all__ = [
    "Base",
    "Booking",
    "Course",
    "Enquiry",
    "EnquiryNote",
    "Enrollment",
    "Expense",
    "Instructor",
    "Invoice",
    "LessonProgress",
    "LicenceApplication",
    "MaintenanceRecord",
    "Notification",
    "Owner",
    "Payment",
    "PaymentAdjustment",
    "School",
    "SchoolMember",
    "Student",
    "StudentInvitation",
    "User",
    "Vehicle",
]
