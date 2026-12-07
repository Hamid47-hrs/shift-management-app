import "server-only";
import type { ShiftType } from "@/generated/prisma/enums";
import { jalaliDayToDatabaseDate, monthCalendar } from "@/lib/calendar/jalali";
import { requireScheduleUser } from "../auth/session";
import { database } from "../db/connection";

export type RosterShift = { id: string; revision: number; shiftType: ShiftType; isNightRestDay: boolean };

export async function readMonthlyRoster(year: number, month: number) {
  await requireScheduleUser();
  const firstDay = jalaliDayToDatabaseDate(year, month, 1);
  const lastDay = jalaliDayToDatabaseDate(year, month, monthCalendar(year, month).days.length);
  const previousDate = new Date(firstDay.getTime() - 86_400_000);
  const nurses = await database().nurse.findMany({
    orderBy: [{ user: { fullName: "asc" } }, { employeeNumber: "asc" }],
    select: {
      id: true, employeeNumber: true, isActive: true,
      user: { select: { fullName: true } },
      assignments: {
        where: { OR: [{ schedule: { year, month } }, { date: previousDate }] },
        select: { id: true, revision: true, date: true, shiftType: true, nightRestForId: true },
      },
    },
  });
  return nurses.map(({ user, assignments, ...nurse }) => {
    const nextDayOfNight = new Set(assignments
      .filter(({ shiftType }) => shiftType === "NIGHT")
      .map(({ date }) => new Date(date.getTime() + 86_400_000).toISOString().slice(0, 10)));
    const shifts = Object.fromEntries(assignments
      .filter(({ date }) => date >= firstDay && date <= lastDay)
      .map(({ date, nightRestForId, ...shift }) => {
        const dateKey = date.toISOString().slice(0, 10);
        return [dateKey, {
          ...shift,
          isNightRestDay: nightRestForId !== null || nextDayOfNight.has(dateKey),
        }];
      })) as Partial<Record<string, RosterShift>>;
    return { ...nurse, name: user.fullName, shifts };
  });
}

export type Roster = Awaited<ReturnType<typeof readMonthlyRoster>>;
