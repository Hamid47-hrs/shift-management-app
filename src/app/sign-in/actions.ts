"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { verifyPassword } from "@/server/auth/password";
import { canViewSchedule, endSession, startSession } from "@/server/auth/session";
import { database } from "@/server/db/connection";
import { monthHref, monthQuery } from "@/lib/calendar/month-selection";

const credentials = z.object({
  username: z.string().trim().min(1).max(128),
  password: z.string().min(1).max(128),
});

export async function signIn(_previous: string, form: FormData) {
  const parsed = credentials.safeParse({ username: form.get("username"), password: form.get("password") });
  if (!parsed.success) return "نام کاربری و گذرواژه را وارد کنید.";
  try {
    const user = await database().user.findUnique({
      where: { username: parsed.data.username },
      select: { id: true, role: true, passwordHash: true },
    });
    const valid = await verifyPassword(parsed.data.password, user?.passwordHash);
    if (!valid || !user) return "نام کاربری یا گذرواژه درست نیست.";
    if (!canViewSchedule(user.role)) return "حساب شما به برنامهٔ شیفت پرستاران دسترسی ندارد.";
    await startSession(user.id);
  } catch {
    return "ورود در حال حاضر ممکن نیست. دوباره تلاش کنید.";
  }
  const { data: month } = monthQuery.safeParse({ year: form.get("year"), month: form.get("month") });
  redirect(month ? monthHref(month) : "/");
}

export async function signOut() {
  await endSession();
  redirect("/sign-in");
}
