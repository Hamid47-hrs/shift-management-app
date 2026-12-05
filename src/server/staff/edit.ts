import "server-only";
import { toJalaali } from "jalaali-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { employeeNumberInput, jobTitles, personnelProfileFields, personnelProfileInput } from "@/features/staff/personnel-fields";
import { Prisma } from "@/generated/prisma/client";
import { canManageStaff, currentUser, requireStaffUser } from "@/server/auth/session";
import { database } from "@/server/db/connection";
import { readPersonnelPhoto } from "./photo";

const personnelId = z.uuid();
const missing = "پرسنل مورد نظر پیدا نشد.";
const stale = "اطلاعات پرسنل تغییر کرده است. صفحه را دوباره باز کنید.";

function birthDateFields(date: Date | null) {
  if (!date) return null;
  try {
    const { jy, jm, jd } = toJalaali(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
    return { year: jy, month: jm, day: jd };
  } catch {
    return null;
  }
}

export async function readPersonnelForEdit(id: string) {
  const user = await requireStaffUser();
  const target = personnelId.safeParse(id);
  if (!target.success) return null;
  const person = await database().user.findUnique({
    where: { id: target.data },
    select: {
      id: true, updatedAt: true, firstName: true, lastName: true, jobTitle: true,
      professionalLicenseNumber: true, nationalId: true, dateOfBirth: true, yearsOfExperience: true,
      monthlyWorkingHours: true, phoneNumber: true, homeAddress: true, profileImageUrl: true,
      nurse: { select: { employeeNumber: true } },
    },
  });
  if (!person) return null;

  const photo = person.profileImageUrl?.trim();
  return {
    user,
    id: person.id,
    updatedAt: person.updatedAt,
    values: {
      firstName: person.firstName ?? "",
      lastName: person.lastName ?? "",
      jobTitle: jobTitles.find((title) => title === person.jobTitle) ?? "",
      professionalLicenseNumber: person.professionalLicenseNumber ?? "",
      nationalId: person.nationalId ?? "",
      dateOfBirth: birthDateFields(person.dateOfBirth),
      yearsOfExperience: person.yearsOfExperience?.toString() ?? "",
      monthlyWorkingHours: person.monthlyWorkingHours?.toString() ?? "",
      phoneNumber: person.phoneNumber ?? "",
      homeAddress: person.homeAddress ?? "",
      employeeNumber: person.nurse?.employeeNumber ?? null,
      photoUrl: photo && /^(?:\/(?![/\\])|https:\/\/)/i.test(photo) ? photo : null,
    },
  };
}

export type PersonnelEditValues = NonNullable<Awaited<ReturnType<typeof readPersonnelForEdit>>>["values"];

export async function updatePersonnel(id: string, updatedAt: Date, form: FormData): Promise<{ error: string }> {
  try {
    const user = await currentUser();
    if (!user || !canManageStaff(user.role)) return { error: "ویرایش اطلاعات پرسنل فقط برای سرپرستار مجاز است." };
    const target = personnelId.safeParse(id);
    if (!target.success) return { error: missing };
    if (!(form instanceof FormData)) return { error: "اطلاعات پرسنلی را بررسی کنید." };

    const db = database();
    const person = await db.user.findUnique({
      where: { id: target.data },
      select: { updatedAt: true, nurse: { select: { id: true, employeeNumber: true } } },
    });
    if (!person) return { error: missing };
    if (person.updatedAt.getTime() !== updatedAt.getTime()) return { error: stale };

    const profile = personnelProfileInput.safeParse(personnelProfileFields(form));
    if (!profile.success) return { error: profile.error.issues[0]?.message ?? "اطلاعات پرسنلی را بررسی کنید." };
    const employee = person.nurse ? employeeNumberInput.safeParse(form.get("employeeNumber")) : null;
    if (employee && !employee.success) return { error: employee.error.issues[0]?.message ?? "شمارهٔ پرسنلی را بررسی کنید." };
    const photo = await readPersonnelPhoto(form.get("photo"));
    if (!photo.ok) return { error: photo.error };
    const { content } = photo;

    await db.user.update({
      where: { id: target.data, updatedAt },
      data: {
        ...profile.data,
        fullName: `${profile.data.firstName} ${profile.data.lastName}`,
        ...(person.nurse && employee?.success && employee.data !== person.nurse.employeeNumber && {
          nurse: { update: { where: { id: person.nurse.id }, data: { employeeNumber: employee.data } } },
        }),
        ...(content && {
          profileImageUrl: `/personal-information/photo/${target.data}`,
          personnelPhoto: { upsert: { create: { content }, update: { content } } },
        }),
      },
      select: { id: true },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return { error: "شمارهٔ پرسنلی قبلاً ثبت شده است." };
      if (error.code === "P2025") return { error: stale };
    }
    return { error: "ذخیرهٔ اطلاعات پرسنل ممکن نشد. دوباره تلاش کنید." };
  }
  revalidatePath("/staff");
  revalidatePath("/");
  revalidatePath("/personal-information");
  revalidatePath(`/staff/${id}/edit`);
  redirect("/staff?updated=1");
}
