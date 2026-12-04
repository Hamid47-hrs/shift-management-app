"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { personnelInput, photoInput } from "@/features/staff/personnel-fields";
import { Prisma } from "@/generated/prisma/client";
import { UserRole } from "@/generated/prisma/enums";
import { hashPassword } from "@/server/auth/password";
import { canManageStaff, currentUser } from "@/server/auth/session";
import { database } from "@/server/db/connection";
import { decodePersonnelPhoto } from "@/server/staff/photo";

export async function createPersonnel(form: FormData): Promise<{ error: string }> {
  try {
    const user = await currentUser();
    if (!user || !canManageStaff(user.role)) return { error: "ثبت پرسنل جدید فقط برای سرپرستار مجاز است." };
    if (!(form instanceof FormData)) return { error: "اطلاعات پرسنلی را بررسی کنید." };

    const parsed = personnelInput.safeParse({
      firstName: form.get("firstName"),
      lastName: form.get("lastName"),
      jobTitle: form.get("jobTitle") ?? "",
      professionalLicenseNumber: form.get("professionalLicenseNumber") ?? "",
      nationalId: form.get("nationalId") ?? "",
      yearsOfExperience: form.get("yearsOfExperience") ?? "",
      monthlyWorkingHours: form.get("monthlyWorkingHours") ?? "",
      phoneNumber: form.get("phoneNumber") ?? "",
      homeAddress: form.get("homeAddress") ?? "",
      username: form.get("username"),
      employeeNumber: form.get("employeeNumber"),
      dateOfBirth: {
        year: form.get("birthYear") ?? "", month: form.get("birthMonth") ?? "", day: form.get("birthDay") ?? "",
      },
      password: { newPassword: form.get("newPassword"), confirmation: form.get("confirmation") },
    });
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "اطلاعات پرسنلی را بررسی کنید." };

    const upload = form.get("photo");
    let content: Awaited<ReturnType<typeof decodePersonnelPhoto>> | undefined;
    if (upload !== null && !(upload instanceof File && !upload.name && !upload.size)) {
      const file = photoInput.safeParse(upload);
      if (!file.success) return { error: file.error.issues[0]?.message ?? "فایل عکس معتبر نیست." };
      try {
        content = await decodePersonnelPhoto(file.data);
      } catch {
        return { error: "فایل انتخاب‌شده عکس معتبر نیست یا ابعاد آن بیش از حد بزرگ است." };
      }
    }

    const { password, employeeNumber, ...profile } = parsed.data;
    const passwordHash = await hashPassword(password.newPassword);
    const id = randomUUID();
    await database().$transaction(async (tx) => {
      await tx.user.create({
        data: {
          ...profile,
          id,
          fullName: `${profile.firstName} ${profile.lastName}`,
          role: UserRole.NURSE,
          passwordHash,
          profileImageUrl: content ? `/personal-information/photo/${id}` : null,
        },
        select: { id: true },
      });
      await tx.nurse.create({ data: { userId: id, employeeNumber }, select: { id: true } });
      if (content) await tx.personnelPhoto.create({ data: { userId: id, content }, select: { userId: true } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "نام کاربری یا شمارهٔ پرسنلی قبلاً ثبت شده است." };
    }
    return { error: "ثبت پرسنل ممکن نشد. دوباره تلاش کنید." };
  }
  revalidatePath("/staff");
  revalidatePath("/");
  redirect("/staff?created=1");
}
