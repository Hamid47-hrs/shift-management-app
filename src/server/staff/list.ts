import "server-only";
import { currentJalaliMonth, jalaliMonthDateRange } from "@/lib/calendar/jalali";
import type { JalaliMonth } from "@/lib/calendar/month-selection";
import { workingShiftTypes } from "@/lib/config/schedule";
import { countMonthlyShiftUnits } from "@/lib/schedule/shift-count";
import { requireStaffUser } from "../auth/session";
import { database } from "../db/connection";

export async function listStaff(month: JalaliMonth = currentJalaliMonth()) {
  const user = await requireStaffUser();
  const date = jalaliMonthDateRange(month.year, month.month);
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
          assignments: {
            where: { schedule: month, date },
            select: { shiftType: true },
          },
          _count: {
            select: {
              assignments: {
                where: { schedule: month, shiftType: { in: workingShiftTypes } },
              },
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
      workingShifts: countMonthlyShiftUnits(nurse?.assignments ?? []),
      workingShiftAssignmentCount: nurse?._count.assignments ?? 0,
    })),
  };
}
