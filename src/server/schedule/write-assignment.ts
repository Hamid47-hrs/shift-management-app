import { Prisma, type PrismaClient, type ShiftAssignment } from "@/generated/prisma/client";
import type { AssignmentCommand } from "@/features/schedule/assignment-schema";
import { jalaliDayToDatabaseDate, persianNumber } from "@/lib/calendar/jalali";
import { maxMonthlyWorkingShifts, workingShiftTypes } from "@/lib/config/schedule";

export class AssignmentConflict extends Error {}

const staleMessage = "این شیفت تغییر کرده یا حذف شده است. شیفت را دوباره از جدول انتخاب کنید.";
export const inactiveNurseMessage = "برای این شیفت یک پرستار فعال انتخاب کنید.";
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

export async function writeAssignment(db: PrismaClient, command: AssignmentCommand) {
  try {
    await db.$transaction(async (tx) => {
      const previous = command.kind === "create" ? null : await tx.shiftAssignment.findUnique({
        where: { id: command.id, revision: command.revision }, select: { nurseId: true, date: true },
      });
      if (command.kind !== "create" && !previous) throw new AssignmentConflict(staleMessage);

      const destinationId = command.kind === "delete" ? null : command.nurseId.toLowerCase();
      // Transfers in either direction take the same locks in the same order.
      const nurses = await tx.$queryRaw<{ id: string; isActive: boolean }[]>`
        SELECT "id", "isActive" FROM "Nurse"
        WHERE "id" IN (${previous?.nurseId ?? null}::uuid, ${destinationId}::uuid)
        ORDER BY "id" FOR UPDATE
      `;
      if (command.kind === "delete") {
        const result = await tx.shiftAssignment.deleteMany({ where: { id: command.id, revision: command.revision } });
        if (!result.count) throw new AssignmentConflict(staleMessage);
        return;
      }

      const { year, month, day } = command.date;
      const date = jalaliDayToDatabaseDate(year, month, day);
      const replacing = command.kind === "replace";
      if (replacing && (previous?.nurseId !== destinationId || previous?.date.getTime() !== date.getTime())) {
        throw new AssignmentConflict(staleMessage);
      }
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
