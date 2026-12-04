import { z } from "zod";
import { assignmentDate } from "@/features/schedule/assignment-schema";
import { newPasswordInput, normalizeDigits, phoneNumberInput } from "@/features/profile/profile-fields";
import { jalaliDayToDatabaseDate, tehranJalaliDate } from "@/lib/calendar/jalali";

export const photoFormats = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
} as const;
export const maxPhotoBytes = 900 * 1024;
export const photoInput = z.file({ error: "فایل عکس معتبر نیست." })
  .min(1, "فایل عکس خالی است.")
  .max(maxPhotoBytes, "حجم عکس باید حداکثر ۹۰۰ کیلوبایت باشد.")
  .mime(Object.keys(photoFormats), "عکس باید از نوع JPEG، PNG یا WebP باشد.");

const required = (label: string, limit: number) => z.string({ error: `${label} را وارد کنید.` })
  .trim().min(1, `${label} را وارد کنید.`).max(limit, `${label} بیش از حد طولانی است.`);
const optional = (label: string, limit: number) => z.string({ error: `${label} معتبر نیست.` })
  .trim().max(limit, `${label} بیش از حد طولانی است.`).transform((value) => value || null);

const birthDateMessage = "تاریخ تولد شمسی را کامل و معتبر وارد کنید.";
const datePart = z.string({ error: birthDateMessage }).trim();
const birthDate = z.object({ day: datePart, month: datePart, year: datePart })
  .transform((value, ctx) => {
    if (!value.day && !value.month && !value.year) return null;
    const parsed = assignmentDate.safeParse(value);
    if (parsed.success) {
      const { year, month, day } = parsed.data;
      const date = jalaliDayToDatabaseDate(year, month, day);
      const today = tehranJalaliDate();
      if (date <= jalaliDayToDatabaseDate(today.jy, today.jm, today.jd)) return date;
    }
    ctx.addIssue({ code: "custom", message: birthDateMessage });
    return z.NEVER;
  });

export const personnelInput = z.object({
  firstName: required("نام", 80),
  lastName: required("نام خانوادگی", 100),
  jobTitle: optional("سمت", 120),
  professionalLicenseNumber: optional("کد نظام", 64),
  nationalId: z.string({ error: "کد ملی باید ۱۰ رقم باشد." }).trim().transform(normalizeDigits)
    .pipe(z.string().regex(/^(?:\d{10})?$/, "کد ملی باید ۱۰ رقم باشد."))
    .transform((value) => value || null),
  dateOfBirth: birthDate,
  yearsOfExperience: z.string({ error: "سابقهٔ کار معتبر نیست." }).trim().transform(normalizeDigits)
    .pipe(z.string().regex(/^\d{0,10}$/, "سابقهٔ کار را به سال و به‌صورت عدد صحیح وارد کنید."))
    .transform((value) => value ? Number(value) : null)
    .pipe(z.int().max(2147483647, "سابقهٔ کار خارج از بازهٔ مجاز است.").nullable()),
  monthlyWorkingHours: z.string({ error: "ساعات موظفی معتبر نیست." }).trim().transform((value) => normalizeDigits(value).replace("٫", "."))
    .pipe(z.string().regex(/^(?:\d{1,4}(?:\.\d{1,2})?)?$/, "ساعات موظفی را با حداکثر دو رقم اعشار وارد کنید."))
    .transform((value) => value || null),
  phoneNumber: z.string({ error: "شماره تماس معتبر نیست." }).trim().pipe(z.union([z.literal(""), phoneNumberInput], {
    error: "شماره تماس معتبر نیست. شمارهٔ ۱۱ رقمی ایران یا شماره با پیش‌شمارهٔ ۹۸ را وارد کنید.",
  })).transform((value) => value || null),
  homeAddress: optional("نشانی منزل", 500),
  username: required("نام کاربری", 128),
  employeeNumber: required("شمارهٔ پرسنلی", 64),
  password: newPasswordInput,
});
