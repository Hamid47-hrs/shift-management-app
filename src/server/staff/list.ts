import "server-only";
import { currentJalaliMonth } from "@/lib/calendar/jalali";
import type { JalaliMonth } from "@/lib/calendar/month-selection";
import { workingShiftTypes } from "@/lib/config/schedule";
import { requireStaffUser } from "../auth/session";
import { database } from "../db/connection";

export async function listStaff(month: JalaliMonth = currentJalaliMonth()) {
  const user = await requireStaffUser();
  const people = await database().user.findMany({
    orderBy: [{ fullName: "asc" }, { id: "asc" }],
    select: {
      id: true,
      fullName: true,
      role: true,
      jobTitle: true,
      professionalLicenseNumber: true,
      yearsOfExperience: true,
      monthlyWorkingHours: true,
      nurse: {
        select: {
          id: true,
          isActive: true,
          employeeNumber: true,
          _count: {
            select: {
              assignments: { where: { schedule: month, shiftType: { in: workingShiftTypes } } },
            },
          },
        },
      },
    },
  });
  return {
    user,
    month,
    people: people.map(({ nurse, ...person }) => ({
      ...person,
      nurse: nurse && { id: nurse.id, isActive: nurse.isActive, employeeNumber: nurse.employeeNumber },
      workingShifts: nurse?._count.assignments ?? 0,
    })),
  };
}
