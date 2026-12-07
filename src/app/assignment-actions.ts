"use server";

import { revalidatePath } from "next/cache";
import { assignmentCommand, assignmentSlot, staffAssignmentCommand } from "@/features/schedule/assignment-schema";
import { jalaliDayToDatabaseDate } from "@/lib/calendar/jalali";
import { canManageStaff, canViewSchedule, currentUser } from "@/server/auth/session";
import { database } from "@/server/db/connection";
import type { RosterShift } from "@/server/schedule/month";
import { AssignmentConflict, inactiveNurseMessage, writeAssignment } from "@/server/schedule/write-assignment";

type Failure = { ok: false; message: string };
type Result = { ok: true } | Failure;
const staffDenied = "تعریف شیفت از لیست پرسنل فقط برای سرپرستار مجاز است.";

async function saveAssignment(input: unknown, fromStaff: boolean): Promise<Result> {
  try {
    const user = await currentUser();
    const allowed = fromStaff ? canManageStaff : canViewSchedule;
    if (!user || !allowed(user.role)) {
      return { ok: false, message: fromStaff ? staffDenied : "برای مدیریت شیفت‌ها باید با حساب مجاز وارد شوید." };
    }
    const parsed = (fromStaff ? staffAssignmentCommand : assignmentCommand).safeParse(input);
    if (!parsed.success) return { ok: false, message: "پرستار، تاریخ شمسی و نوع شیفت را بررسی کنید." };
    await writeAssignment(database(), parsed.data);
  } catch (error) {
    if (error instanceof AssignmentConflict) {
      revalidatePath("/");
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "ثبت تغییرات ممکن نشد. دوباره تلاش کنید." };
  }
  revalidatePath("/");
  revalidatePath("/staff");
  return { ok: true };
}

export async function changeAssignment(input: unknown) {
  return saveAssignment(input, false);
}

export async function changeStaffAssignment(input: unknown) {
  return saveAssignment(input, true);
}

export async function readStaffAssignment(input: unknown): Promise<{ ok: true; shift: RosterShift | null } | Failure> {
  try {
    const user = await currentUser();
    if (!user || !canManageStaff(user.role)) return { ok: false, message: staffDenied };
    const parsed = assignmentSlot.safeParse(input);
    if (!parsed.success) return { ok: false, message: "پرستار و تاریخ شمسی را بررسی کنید." };
    const { nurseId, date: { year, month, day } } = parsed.data;
    const date = jalaliDayToDatabaseDate(year, month, day);
    const nurse = await database().nurse.findUnique({
      where: { id: nurseId },
      select: {
        isActive: true,
        assignments: {
          where: { date },
          select: { id: true, revision: true, shiftType: true, nightRestForId: true },
        },
      },
    });
    if (!nurse?.isActive) return { ok: false, message: inactiveNurseMessage };
    const [shift] = nurse.assignments;
    const previousDay = await database().shiftAssignment.findUnique({
      where: { nurseId_date: { nurseId, date: new Date(date.getTime() - 86_400_000) } },
      select: { shiftType: true },
    });
    return {
      ok: true,
      shift: shift ? {
        id: shift.id,
        revision: shift.revision,
        shiftType: shift.shiftType,
        isNightRestDay: shift.nightRestForId !== null || previousDay?.shiftType === "NIGHT",
      } : null,
    };
  } catch {
    return { ok: false, message: "بررسی شیفت ممکن نشد. دوباره تلاش کنید." };
  }
}
