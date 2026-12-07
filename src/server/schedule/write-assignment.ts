import { Prisma, type PrismaClient, type ShiftAssignment } from "@/generated/prisma/client";
import type { AssignmentCommand } from "@/features/schedule/assignment-schema";
import { toJalaali } from "jalaali-js";
import { jalaliDayToDatabaseDate, persianNumber } from "@/lib/calendar/jalali";
import { maxMonthlyWorkingShifts, workingShiftTypes } from "@/lib/config/schedule";

export class AssignmentConflict extends Error {}

const staleMessage = "این شیفت تغییر کرده یا حذف شده است. شیفت را دوباره از جدول انتخاب کنید.";
export const inactiveNurseMessage = "برای این شیفت یک پرستار فعال انتخاب کنید.";
export const lockedNightRestMessage = "روز تعطیل پس از شیفت شب تا زمانی که شیفت شب برقرار است، قابل تغییر یا حذف نیست.";
const unavailableNightRestMessage = "برای ثبت شیفت شب، روز بعد باید خالی یا تعطیل باشد.";
const dayMs = 86_400_000; // PostgreSQL DATE values are represented at midnight UTC.

async function validateSchedule(
  tx: Prisma.TransactionClient,
  { nurseId, scheduleId, date, shiftType }: Pick<ShiftAssignment, "nurseId" | "scheduleId" | "date" | "shiftType">,
) {
  const working = { nurseId, shiftType: { in: workingShiftTypes } };
  const count = await tx.shiftAssignment.count({ where: { ...working, scheduleId } });
  if (count > maxMonthlyWorkingShifts) {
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
  if (missingRest) throw new AssignmentConflict("روز بعد از شیفت شب باید برای این پرستار بدون شیفت کاری باشد.");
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

async function assertNotLockedNightRest(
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
    throw new AssignmentConflict(lockedNightRestMessage);
  }
}

async function releaseNightRest(tx: Prisma.TransactionClient, nightId: string) {
  const rest = await tx.shiftAssignment.findUnique({
    where: { nightRestForId: nightId },
    select: { id: true, isGeneratedNightRest: true },
  });
  if (!rest) return;
  if (rest.isGeneratedNightRest) {
    await tx.shiftAssignment.delete({ where: { id: rest.id } });
  } else {
    await tx.shiftAssignment.update({
      where: { id: rest.id },
      data: { nightRestForId: null },
    });
  }
}

export async function ensureNightRest(tx: Prisma.TransactionClient, nightId: string, nurseId: string, nightDate: Date) {
  const restDate = new Date(nightDate.getTime() + dayMs);
  const existing = await tx.shiftAssignment.findUnique({
    where: { nurseId_date: { nurseId, date: restDate } },
    select: { id: true, shiftType: true, nightRestForId: true },
  });
  if (existing) {
    if (existing.shiftType !== "OFF" || (existing.nightRestForId && existing.nightRestForId !== nightId)) {
      throw new AssignmentConflict(unavailableNightRestMessage);
    }
    if (existing.nightRestForId === null) {
      await tx.shiftAssignment.update({
        where: { id: existing.id },
        data: { nightRestForId: nightId, isGeneratedNightRest: false },
      });
    }
    return;
  }

  const { jy, jm } = toJalaali(restDate.getUTCFullYear(), restDate.getUTCMonth() + 1, restDate.getUTCDate());
  const period = { year: jy, month: jm };
  await tx.shiftSchedule.createMany({ data: [period], skipDuplicates: true });
  const schedule = await tx.shiftSchedule.findUniqueOrThrow({ where: { year_month: period }, select: { id: true } });
  await tx.shiftAssignment.create({
    data: {
      nurseId,
      scheduleId: schedule.id,
      date: restDate,
      shiftType: "OFF",
      nightRestForId: nightId,
      isGeneratedNightRest: true,
    },
  });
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
        select: { id: true, nurseId: true, date: true, shiftType: true, nightRestForId: true },
      });
      if (command.kind !== "create" && !previous) throw new AssignmentConflict(staleMessage);

      if (previous?.nightRestForId) throw new AssignmentConflict(lockedNightRestMessage);
      if (previous) await assertNotLockedNightRest(tx, previous.nurseId, previous.date);

      if (command.kind === "delete") {
        if (previous?.shiftType === "NIGHT") await releaseNightRest(tx, command.id);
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
      await assertNotLockedNightRest(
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
      const sameNight = previous?.shiftType === "NIGHT" && command.shiftType === "NIGHT" &&
        previous.nurseId === destinationId && previous.date.getTime() === date.getTime();
      if (previous?.shiftType === "NIGHT" && !sameNight) await releaseNightRest(tx, previous.id);
      let savedId: string;
      if (command.kind === "create") {
        const saved = await tx.shiftAssignment.create({ data, select: { id: true } });
        savedId = saved.id;
      } else {
        const result = await tx.shiftAssignment.updateMany({
          where: { id: command.id, revision: command.revision },
          data: { ...data, revision: { increment: 1 } },
        });
        if (!result.count) throw new AssignmentConflict(staleMessage);
        savedId = command.id;
      }

      // The original row has been replaced on an edit or move. A conflict rolls back the whole write.
      await validateSchedule(tx, data);
      if (command.shiftType === "NIGHT") await ensureNightRest(tx, savedId, destinationId, date);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AssignmentConflict("برای این پرستار در تاریخ انتخاب‌شده شیفتی ثبت شده است.");
    }
    throw error;
  }
}
