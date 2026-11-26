import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { AssignmentCommand } from "@/features/schedule/assignment-schema";
import { jalaliDayToDatabaseDate } from "@/lib/calendar/jalali";

export class AssignmentConflict extends Error {}

const staleMessage = "این شیفت تغییر کرده یا حذف شده است. فرم را ببندید و برنامهٔ به‌روز را بررسی کنید.";

export async function writeAssignment(db: PrismaClient, command: AssignmentCommand) {
  try {
    await db.$transaction(async (tx) => {
      if (command.kind === "delete") {
        const result = await tx.shiftAssignment.deleteMany({ where: { id: command.id, revision: command.revision } });
        if (!result.count) throw new AssignmentConflict(staleMessage);
        return;
      }

      const previous = command.kind === "update"
        ? await tx.shiftAssignment.findUnique({ where: { id: command.id }, select: { nurseId: true, revision: true } })
        : null;
      if (command.kind === "update" && previous?.revision !== command.revision) {
        throw new AssignmentConflict(staleMessage);
      }

      if (command.nurseId !== previous?.nurseId) {
        // Keep the destination active until this write commits, including concurrent deactivation.
        const [nurse] = await tx.$queryRaw<{ isActive: boolean }[]>`
          SELECT "isActive" FROM "Nurse" WHERE "id" = ${command.nurseId}::uuid FOR SHARE
        `;
        if (!nurse?.isActive) throw new AssignmentConflict("برای این شیفت یک پرستار فعال انتخاب کنید.");
      }

      const { year, month, day } = command.date;
      const period = { year, month };
      await tx.shiftSchedule.createMany({ data: [period], skipDuplicates: true });
      const schedule = await tx.shiftSchedule.findUniqueOrThrow({ where: { year_month: period }, select: { id: true } });
      const data = {
        scheduleId: schedule.id,
        date: jalaliDayToDatabaseDate(year, month, day),
        nurseId: command.nurseId,
        shiftType: command.shiftType,
      };
      if (command.kind === "create") {
        await tx.shiftAssignment.create({ data });
        return;
      }

      const result = await tx.shiftAssignment.updateMany({
        where: { id: command.id, revision: command.revision },
        data: { ...data, revision: { increment: 1 } },
      });
      if (!result.count) throw new AssignmentConflict(staleMessage);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AssignmentConflict("برای این پرستار در تاریخ انتخاب‌شده شیفتی ثبت شده است.");
    }
    throw error;
  }
}
