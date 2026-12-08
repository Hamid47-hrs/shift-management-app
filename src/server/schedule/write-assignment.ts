import { Prisma, type PrismaClient, type ShiftAssignment } from "@/generated/prisma/client";
import type { AssignmentCommand } from "@/features/schedule/assignment-schema";
import { jalaliDayToDatabaseDate, persianNumber } from "@/lib/calendar/jalali";
import { maxMonthlyWorkingShifts, workingShiftTypes } from "@/lib/config/schedule";
import { countMonthlyShiftUnits } from "@/lib/schedule/shift-count";

export class AssignmentConflict extends Error {}

const staleMessage = "این شیفت تغییر کرده یا حذف شده است. شیفت را دوباره از جدول انتخاب کنید.";
export const inactiveNurseMessage = "برای این شیفت یک پرستار فعال انتخاب کنید.";
export const nightRestRequiredMessage = "روز پس از شیفت شب باید خالی بماند.";
const dayMs = 86_400_000; // PostgreSQL DATE values are represented at midnight UTC.

async function validateSchedule(
  tx: Prisma.TransactionClient,
  { nurseId, scheduleId, date, shiftType }: Pick<ShiftAssignment, "nurseId" | "scheduleId" | "date" | "shiftType">,
) {
  const working = { nurseId, shiftType: { in: workingShiftTypes } };
  const assignments = await tx.shiftAssignment.findMany({
    where: { nurseId, scheduleId },
    select: { shiftType: true },
  });
  if (countMonthlyShiftUnits(assignments) > maxMonthlyWorkingShifts) {
    throw new AssignmentConflict(`این پرستار در یک ماه شمسی نمی‌تواند بیش از ${persianNumber.format(maxMonthlyWorkingShifts)} شیفت کاری داشته باشد.`);
  }
  if (!workingShiftTypes.includes(shiftType)) return;

  const time = date.getTime();
  const neighbors = await tx.shiftAssignment.findMany({
    where: { ...working, date: { in: [-2, -1, 1, 2].map((days) => new Date(time + days * dayMs)) } },
    select: { date: true, shiftType: true },
  });
  if (shiftType === "NIGHT" && neighbors.some((shift) => shift.shiftType === "NIGHT")) {
    throw new AssignmentConflict("بین دو شیفت شب این پرستار باید دست‌کم دو روز کامل فاصله باشد.");
  }
  const missingRest = neighbors.some((shift) =>
    (shift.date.getTime() === time - dayMs && shift.shiftType === "NIGHT") ||
    (shift.date.getTime() === time + dayMs && shiftType === "NIGHT")
  );
  if (missingRest) throw new AssignmentConflict("بین شیفت کاری و شیفت شب باید فاصلهٔ کامل رعایت شود.");
  if (shiftType === "NIGHT") {
    const followingDate = new Date(time + dayMs);
    const followingAssignment = await tx.shiftAssignment.findUnique({
      where: { nurseId_date: { nurseId, date: followingDate } },
      select: { id: true },
    });
    if (followingAssignment) throw new AssignmentConflict(nightRestRequiredMessage);
  }
}

async function validateNightSpacing(
  tx: Prisma.TransactionClient,
  nurseId: string,
  date: Date,
  exceptId?: string,
) {
  const neighbors = await tx.shiftAssignment.findMany({
    where: {
      nurseId,
      shiftType: "NIGHT",
      ...(exceptId ? { id: { not: exceptId } } : {}),
      date: { in: [-2, -1, 1, 2].map((days) => new Date(date.getTime() + days * dayMs)) },
    },
    select: { id: true },
  });
  if (neighbors.length) {
    throw new AssignmentConflict("بین دو شیفت شب این پرستار باید دست‌کم دو روز کامل فاصله باشد.");
  }
}

async function assertNoPreviousNight(
  tx: Prisma.TransactionClient,
  nurseId: string,
  date: Date,
  allowedNightId?: string,
) {
  const precedingNight = await tx.shiftAssignment.findUnique({
    where: { nurseId_date: { nurseId, date: new Date(date.getTime() - dayMs) } },
    select: { id: true, shiftType: true },
  });
  if (precedingNight?.shiftType === "NIGHT" && precedingNight.id !== allowedNightId) {
    throw new AssignmentConflict(nightRestRequiredMessage);
  }
}

export async function writeAssignment(db: PrismaClient, command: AssignmentCommand) {
  try {
    await db.$transaction(async (tx) => {
      const observed = command.kind === "create" ? null : await tx.shiftAssignment.findUnique({
        where: { id: command.id }, select: { nurseId: true },
      });
      if (command.kind !== "create" && !observed) throw new AssignmentConflict(staleMessage);
      const destinationIdForLock = command.kind === "delete" ? null : command.nurseId.toLowerCase();
      // Transfers in either direction take the same locks in the same order.
      const nurses = await tx.$queryRaw<{ id: string; isActive: boolean }[]>`
        SELECT "id", "isActive" FROM "Nurse"
        WHERE "id" IN (${observed?.nurseId ?? null}::uuid, ${destinationIdForLock}::uuid)
        ORDER BY "id" FOR UPDATE
      `;
      const previous = command.kind === "create" ? null : await tx.shiftAssignment.findUnique({
        where: { id: command.id, revision: command.revision },
        select: { id: true, nurseId: true, date: true, shiftType: true },
      });
      if (command.kind !== "create" && !previous) throw new AssignmentConflict(staleMessage);

      if (previous) await assertNoPreviousNight(tx, previous.nurseId, previous.date);

      if (command.kind === "delete") {
        const result = await tx.shiftAssignment.deleteMany({ where: { id: command.id, revision: command.revision } });
        if (!result.count) throw new AssignmentConflict(staleMessage);
        return;
      }

      const { year, month, day } = command.date;
      const destinationId = command.nurseId.toLowerCase();
      const date = jalaliDayToDatabaseDate(year, month, day);
      const replacing = command.kind === "replace";
      if (replacing && (previous?.nurseId !== destinationId || previous?.date.getTime() !== date.getTime())) {
        throw new AssignmentConflict(staleMessage);
      }
      if (command.shiftType === "NIGHT") {
        await validateNightSpacing(tx, destinationId, date,
          previous?.shiftType === "NIGHT" ? previous.id : undefined);
      }
      await assertNoPreviousNight(
        tx,
        destinationId,
        date,
        previous?.shiftType === "NIGHT" && previous.nurseId === destinationId ? previous.id : undefined,
      );
      if ((replacing || destinationId !== previous?.nurseId) && !nurses.find((nurse) => nurse.id === destinationId)?.isActive) {
        throw new AssignmentConflict(inactiveNurseMessage);
      }

      const period = { year, month };
      await tx.shiftSchedule.createMany({ data: [period], skipDuplicates: true });
      const schedule = await tx.shiftSchedule.findUniqueOrThrow({ where: { year_month: period }, select: { id: true } });
      const data = {
        scheduleId: schedule.id,
        date,
        nurseId: command.nurseId,
        shiftType: command.shiftType,
      };
      if (command.kind === "create") {
        await tx.shiftAssignment.create({ data });
      } else {
        const result = await tx.shiftAssignment.updateMany({
          where: { id: command.id, revision: command.revision },
          data: { ...data, revision: { increment: 1 } },
        });
        if (!result.count) throw new AssignmentConflict(staleMessage);
      }

      // The original row has been replaced on an edit or move. A conflict rolls back the whole write.
      await validateSchedule(tx, data);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AssignmentConflict("برای این پرستار در تاریخ انتخاب‌شده شیفتی ثبت شده است.");
    }
    throw error;
  }
}
