"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { verifyPassword } from "@/server/auth/password";
import { endSession, signedInPath, startSession } from "@/server/auth/session";
import { clearLoginAttempts, consumeLoginAttempt } from "@/server/auth/login-rate-limit";
import { database } from "@/server/db/connection";
import { monthQuery } from "@/lib/calendar/month-selection";

const credentials = z.object({
  username: z.string().trim().min(1).max(128),
  password: z.string().min(1).max(128),
});

export async function signIn(_previous: string, form: FormData) {
  const parsed = credentials.safeParse({ username: form.get("username"), password: form.get("password") });
  if (!parsed.success) return "نام کاربری و گذرواژه را وارد کنید.";
  const { data: month } = monthQuery.safeParse({ year: form.get("year"), month: form.get("month") });
  let destination: string;
  try {
    const db = database();
    if (!await consumeLoginAttempt(db, parsed.data.username)) return "نام کاربری یا گذرواژه درست نیست.";
    const user = await db.user.findUnique({
      where: { username: parsed.data.username },
      select: { id: true, role: true, passwordHash: true },
    });
    const valid = await verifyPassword(parsed.data.password, user?.passwordHash);
    if (!valid || !user) return "نام کاربری یا گذرواژه درست نیست.";
    const home = signedInPath(user.role, month);
    if (!home) return "حساب شما دسترسی لازم برای ورود را ندارد.";
    await clearLoginAttempts(db, parsed.data.username);
    await startSession(user.id);
    destination = home;
  } catch {
    return "ورود در حال حاضر ممکن نیست. دوباره تلاش کنید.";
  }
  redirect(destination);
}

export async function signOut() {
  await endSession();
  redirect("/sign-in");
}
