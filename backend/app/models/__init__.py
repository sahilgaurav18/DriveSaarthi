"""Centralized SQLAlchemy model registry for Alembic autogenerate & app imports."""

from app.models.base import Base
from app.models.booking import Booking
from app.models.course import Course
from app.models.instructor import Instructor
from app.models.licence import LicenceApplication
from app.models.notification import Notification
from app.models.payment import Invoice, Payment
from app.models.progress import LessonProgress
from app.models.school import School, SchoolMember
from app.models.student import Enrollment, Student
from app.models.user import User
from app.models.vehicle import Vehicle

__all__ = [
    "Base",
    "Booking",
    "Course",
    "Enrollment",
    "Instructor",
    "Invoice",
    "LessonProgress",
    "LicenceApplication",
    "Notification",
    "Payment",
    "School",
    "SchoolMember",
    "Student",
    "User",
    "Vehicle",
]
