import "server-only";
import type { ShiftType } from "@/generated/prisma/enums";
import { requireScheduleUser } from "../auth/session";
import { database } from "../db/connection";

export type RosterShift = { id: string; revision: number; shiftType: ShiftType };

export async function readMonthlyRoster(year: number, month: number) {
  await requireScheduleUser();
  const nurses = await database().nurse.findMany({
    orderBy: [{ user: { fullName: "asc" } }, { employeeNumber: "asc" }],
    select: {
      id: true, employeeNumber: true, isActive: true,
      user: { select: { fullName: true } },
      assignments: {
        where: { schedule: { year, month } },
        select: { id: true, revision: true, date: true, shiftType: true },
      },
    },
  });
  return nurses.map(({ user, assignments, ...nurse }) => ({
    ...nurse, name: user.fullName,
    shifts: Object.fromEntries(assignments.map(({ date, ...shift }) => [date.toISOString().slice(0, 10), shift])) as Partial<Record<string, RosterShift>>,
  }));
}

export type Roster = Awaited<ReturnType<typeof readMonthlyRoster>>;
