/**
 * Fetches live operational data from the FastAPI backend (`/api/v1/*`)
 * and maps it into DriveSaarthi's frontend store shape using `api-mappers.ts`.
 *
 * Role-aware: only calls endpoints permitted for the signed-in role so
 * Staff, Instructor, and Student portals avoid unnecessary 403 requests.
 */

import {
  mapBookingToLesson,
  mapCourseFromApi,
  mapInstructorFromApi,
  mapEnquiryStatusFromApi,
  mapLicenceFromApi,
  mapMemberToStaff,
  mapNotificationToActivity,
  mapPaymentFromApi,
  mapRevenueSeriesFromApi,
  mapSchoolToSettings,
  mapStudentFromApi,
  mapVehicleFromApi,
} from "@/lib/api-mappers";
import { getStoredSession } from "@/services/auth.service";
import { bookingService } from "@/services/booking.service";
import { courseService } from "@/services/course.service";
import { enquiryService } from "@/services/enquiry.service";
import { instructorService } from "@/services/instructor.service";
import { maintenanceService } from "@/services/maintenance.service";
import { licenceService } from "@/services/licence.service";
import { notificationService } from "@/services/notification.service";
import { paymentService } from "@/services/payment.service";
import { reportService } from "@/services/report.service";
import { schoolService } from "@/services/school.service";
import { studentService } from "@/services/student.service";
import { vehicleService } from "@/services/vehicle.service";
import { UserRole } from "@/types/auth";
import {
  CourseRecord,
  InstructorRecord,
  PersistedOwnerState,
  SchoolSettings,
  StudentRecord,
  VehicleRecord,
} from "@/types/owner";

export interface BackendSyncResult {
  patch: Partial<PersistedOwnerState>;
  loadedResources: string[];
  failedResources: Array<{ resource: string; error: string }>;
}

function getErrMsg(reason: unknown): string {
  if (reason instanceof Error) return reason.message;
  return "Request failed";
}

export async function loadBackendOwnerState(
  baseSettings: SchoolSettings,
  roleOverride?: UserRole
): Promise<BackendSyncResult> {
  const role: UserRole = roleOverride ?? getStoredSession()?.role ?? "owner";
  const isOwner = role === "owner";
  const isStaffOrOwner = role === "owner" || role === "staff";
  const canViewFleet = role === "owner" || role === "staff" || role === "instructor";
  const canViewBilling = role === "owner" || role === "staff" || role === "student";

  const [
    schoolRes,
    membersRes,
    coursesRes,
    instructorsRes,
    vehiclesRes,
    studentsRes,
    bookingsRes,
    paymentsRes,
    licencesRes,
    notificationsRes,
    revenueRes,
    enquiriesRes,
    maintenanceRes,
  ] = await Promise.allSettled([
    schoolService.getCurrent(),
    isOwner ? schoolService.listMembers() : Promise.resolve(null),
    courseService.list({ page_size: 200 }),
    instructorService.list({ page_size: 200 }),
    canViewFleet ? vehicleService.list({ page_size: 200 }) : Promise.resolve(null),
    studentService.list({ page_size: 200 }),
    bookingService.list({ page_size: 200 }),
    canViewBilling ? paymentService.listPayments({ page_size: 200 }) : Promise.resolve(null),
    role !== "instructor" ? licenceService.list({ page_size: 200 }) : Promise.resolve(null),
    notificationService.list({ page_size: 50 }),
    isOwner ? reportService.getRevenueReport() : Promise.resolve(null),
    isStaffOrOwner ? enquiryService.list({ page_size: 200 }) : Promise.resolve(null),
    canViewFleet ? maintenanceService.list({ page_size: 200 }) : Promise.resolve(null),
  ]);

  const patch: Partial<PersistedOwnerState> = {};
  const loadedResources: string[] = [];
  const failedResources: Array<{ resource: string; error: string }> = [];

  const track = <T,>(
    name: string,
    res: PromiseSettledResult<T | null>,
    onSuccess: (val: T) => void
  ) => {
    if (res.status === "fulfilled") {
      if (res.value !== null) {
        onSuccess(res.value);
        loadedResources.push(name);
      }
    } else {
      failedResources.push({ resource: name, error: getErrMsg(res.reason) });
    }
  };

  track("school", schoolRes, (school) => {
    patch.settings = mapSchoolToSettings(school, baseSettings);
  });

  track("members", membersRes, (members) => {
    if (members) patch.staff = members.map(mapMemberToStaff);
  });

  let courses: CourseRecord[] = [];
  track("courses", coursesRes, (res) => {
    courses = res.items.map(mapCourseFromApi);
    patch.courses = courses;
  });

  let instructors: InstructorRecord[] = [];
  track("instructors", instructorsRes, (res) => {
    instructors = res.items.map((i) => mapInstructorFromApi(i));
    patch.instructors = instructors;
  });

  let vehicles: VehicleRecord[] = [];
  track("vehicles", vehiclesRes, (res) => {
    if (res) {
      vehicles = res.items.map(mapVehicleFromApi);
      patch.vehicles = vehicles;
    }
  });
  if (patch.instructors && patch.vehicles) {
    patch.instructors = patch.instructors.map((instructor) => ({
      ...instructor,
      assignedVehicleId:
        vehicles.find((vehicle) => vehicle.assignedInstructorId === instructor.id)?.id ?? "",
    }));
  }

  let students: StudentRecord[] = [];
  track("students", studentsRes, (res) => {
    students = res.items.map(mapStudentFromApi);
    patch.students = students;
  });

  const studentMap = new Map(students.map((s) => [s.id, s]));
  const instructorMap = new Map(instructors.map((i) => [i.id, i]));
  const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));
  const courseMap = new Map(courses.map((c) => [c.id, c]));

  track("bookings", bookingsRes, (res) => {
    const mappedLessons = res.items.map((b) =>
      mapBookingToLesson(b, {
        students: studentMap,
        instructors: instructorMap,
        vehicles: vehicleMap,
        courses: courseMap,
      })
    );
    patch.lessons = mappedLessons;
    // Derive attendance log directly from persisted backend bookings (`completed` / `no_show`).
    patch.attendance = res.items
      .filter((b) => b.status === "completed" || b.status === "no_show")
      .map((b) => {
        const stu = studentMap.get(b.student_id);
        const inst = instructorMap.get(b.instructor_id);
        const lessonDate = b.scheduled_start.slice(0, 10);
        return {
          id: `ATT-BKG-${b.id}`,
          date: lessonDate,
          lessonId: b.id,
          studentId: b.student_id,
          student: stu?.name ?? "Student",
          instructorId: b.instructor_id,
          instructor: inst?.name ?? "Instructor",
          status: (b.status === "no_show" ? "Absent" : "Present") as "Present" | "Absent",
          feedback: b.instructor_notes ?? "",
          recordedAt: b.updated_at ? b.updated_at.replace("T", " ").slice(0, 16) : lessonDate,
        };
      });
  });

  track("payments", paymentsRes, (res) => {
    if (res) {
      patch.payments = res.items.map((p) => mapPaymentFromApi(p, studentMap));
    }
  });

  track("licences", licencesRes, (res) => {
    if (res) {
      patch.licences = res.items.map((l) => mapLicenceFromApi(l, studentMap));
    }
  });

  track("notifications", notificationsRes, (res) => {
    patch.activities = res.items.map(mapNotificationToActivity);
  });

  track("revenue", revenueRes, (res) => {
    if (res && isStaffOrOwner) {
      patch.monthlySeries = mapRevenueSeriesFromApi(res);
    }
  });

  track("enquiries", enquiriesRes, (res) => {
    if (res) {
      patch.inquiries = res.items.map((e) => {
        const course = e.interested_course_id ? courseMap.get(e.interested_course_id) : undefined;
        return {
          id: e.id,
          name: e.full_name,
          phone: e.phone,
          email: e.email ?? "",
          source: (["Walk-in", "Phone", "Website", "Referral", "WhatsApp"].includes(e.source)
            ? e.source
            : "Walk-in") as "Walk-in" | "Phone" | "Website" | "Referral" | "WhatsApp",
          courseId: e.interested_course_id ?? "",
          courseInterest: course?.name ?? "Driving Course",
          status: mapEnquiryStatusFromApi(e.status),
          followUpDate: e.follow_up_date ?? "",
          notes: e.notes ?? "",
          createdAt: e.created_at.slice(0, 10),
          history: (e.follow_up_notes ?? []).map((n) => ({
            id: n.id,
            date: n.created_at.slice(0, 10),
            note: n.note,
            status: mapEnquiryStatusFromApi(e.status),
          })),
        };
      });
    }
  });

  track("maintenance", maintenanceRes, (res) => {
    if (res && patch.vehicles) {
      const byVeh = new Map<string, typeof patch.vehicles[number]["maintenanceRecords"]>();
      for (const m of res.items) {
        const list = byVeh.get(m.vehicle_id) ?? [];
        list.push({
          id: m.id,
          date: m.service_date,
          type: (m.category.charAt(0).toUpperCase() + m.category.slice(1)) as "Service",
          description: m.description,
          cost: Number(m.cost) || 0,
          odometerKm: m.odometer_km ?? 0,
          status: m.status === "completed" ? "Completed" : m.status === "in_progress" ? "Scheduled" : "Scheduled",
        });
        byVeh.set(m.vehicle_id, list);
      }
      patch.vehicles = patch.vehicles.map((v) => ({
        ...v,
        maintenanceRecords: byVeh.get(v.id) ?? [],
      }));
    }
  });

  return { patch, loadedResources, failedResources };
}
