import "server-only";
import { currentJalaliMonth, jalaliMonthDateRange } from "@/lib/calendar/jalali";
import type { JalaliMonth } from "@/lib/calendar/month-selection";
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
    })),
  };
}
