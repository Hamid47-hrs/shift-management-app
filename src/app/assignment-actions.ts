"use server";

import { revalidatePath } from "next/cache";
import { assignmentCommand } from "@/features/schedule/assignment-schema";
import { canViewSchedule, currentUser } from "@/server/auth/session";
import { database } from "@/server/db/connection";
import { AssignmentConflict, writeAssignment } from "@/server/schedule/write-assignment";

type Result = { ok: true } | { ok: false; message: string };

export async function changeAssignment(input: unknown): Promise<Result> {
  try {
    const user = await currentUser();
    if (!user || !canViewSchedule(user.role)) {
      return { ok: false, message: "برای مدیریت شیفت‌ها باید با حساب مجاز وارد شوید." };
    }
    const parsed = assignmentCommand.safeParse(input);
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
