"""Aggregated API v1 router registering all DriveSaarthi domain endpoints."""

from fastapi import APIRouter

from app.api.v1 import (
    auth,
    bookings,
    courses,
    enquiries,
    expenses,
    files,
    instructors,
    licences,
    maintenance,
    notifications,
    owners,
    payments,
    progress,
    public,
    reports,
    schools,
    students,
    vehicles,
)

api_v1_router = APIRouter()

api_v1_router.include_router(public.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(owners.router)
api_v1_router.include_router(schools.router)
api_v1_router.include_router(courses.router)
api_v1_router.include_router(instructors.router)
api_v1_router.include_router(vehicles.router)
api_v1_router.include_router(maintenance.router)
api_v1_router.include_router(students.router)
api_v1_router.include_router(enquiries.router)
api_v1_router.include_router(bookings.router)
api_v1_router.include_router(progress.router)
api_v1_router.include_router(licences.router)
api_v1_router.include_router(payments.router)
api_v1_router.include_router(expenses.router)
api_v1_router.include_router(notifications.router)
api_v1_router.include_router(reports.router)
api_v1_router.include_router(files.router)
