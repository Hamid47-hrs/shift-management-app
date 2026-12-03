"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { passwordInput, phoneInput } from "@/features/profile/profile-fields";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { clearSessionCookie, currentUser } from "@/server/auth/session";
import { database } from "@/server/db/connection";

export type ProfileResult = { ok: true } | { ok: false; error: string };

const signInError = "برای تغییر اطلاعات پرسنلی وارد حساب خود شوید.";

export async function changePhoneNumber(form: FormData): Promise<ProfileResult> {
  try {
    const user = await currentUser();
    if (!user) return { ok: false, error: signInError };
    const parsed = phoneInput.safeParse(form instanceof FormData ? {
      phone: form.get("phone"), confirmed: form.get("confirmed"),
    } : null);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "شمارهٔ تماس را بررسی کنید." };
    await database().user.update({ where: { id: user.id }, data: { phoneNumber: parsed.data.phone }, select: { id: true } });
  } catch {
    return { ok: false, error: "ذخیرهٔ شماره تماس ممکن نشد. دوباره تلاش کنید." };
  }
  revalidatePath("/personal-information");
  return { ok: true };
}

export async function changePassword(_previous: ProfileResult | null, form: FormData): Promise<ProfileResult> {
  try {
    const user = await currentUser();
    if (!user) return { ok: false, error: signInError };
    const parsed = passwordInput.safeParse(form instanceof FormData ? {
      currentPassword: form.get("currentPassword"), newPassword: form.get("newPassword"), confirmation: form.get("confirmation"),
    } : null);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "رمزهای عبور را بررسی کنید." };
    const db = database();
    const account = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
    const valid = await verifyPassword(parsed.data.currentPassword, account?.passwordHash);
    if (!valid || !account) return { ok: false, error: "رمز عبور فعلی درست نیست." };

    const passwordHash = await hashPassword(parsed.data.newPassword);
    const changed = await db.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id: user.id, passwordHash: account.passwordHash },
        data: { passwordHash },
      });
      if (!count) return false;
      await tx.session.deleteMany({ where: { userId: user.id } });
      return true;
    });
    if (!changed) return { ok: false, error: "رمز عبور حساب تغییر کرده است. دوباره وارد شوید." };
  } catch {
    return { ok: false, error: "تغییر رمز عبور ممکن نشد. دوباره تلاش کنید." };
  }
  await clearSessionCookie();
  redirect("/sign-in");
}
