import "server-only";
import { redirect } from "next/navigation";
import type { ShiftType } from "@/generated/prisma/enums";
import { monthHref, type JalaliMonth } from "@/lib/calendar/month-selection";
import { jalaliMonthDateRange } from "@/lib/calendar/jalali";
import { countMonthlyShiftUnits } from "@/lib/schedule/shift-count";
import { currentUser, signedInPath } from "@/server/auth/session";
import { database } from "@/server/db/connection";

export async function readPersonalSchedule(month: JalaliMonth) {
  const user = await currentUser();
  if (!user) redirect(monthHref(month, "/sign-in"));
  if (user.role !== "NURSE") redirect(signedInPath(user.role, month) ?? "/");

  const date = jalaliMonthDateRange(month.year, month.month);
  const nurse = await database().nurse.findUnique({
    where: { userId: user.id },
    select: {
      assignments: {
        where: { schedule: { year: month.year, month: month.month }, date },
        select: { date: true, shiftType: true },
      },
    },
  });
  const assignments = nurse?.assignments ?? [];
  return {
    name: user.fullName,
    shifts: Object.fromEntries(
      assignments.map(({ date, shiftType }) => [date.toISOString().slice(0, 10), shiftType]),
    ) as Record<string, ShiftType>,
    workingShiftCount: countMonthlyShiftUnits(assignments),
  };
}
