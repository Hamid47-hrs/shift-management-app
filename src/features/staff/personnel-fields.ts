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

export const jobTitles = [
  "سرپرستار رسمی",
  "پرستار رسمی",
  "پرستار قراردادی",
  "پرستار شرکتی",
  "پرستار پیمانی",
  "پرستار طرحی",
  "پرستار تمدید طرح",
  "کمک پرستار",
  "بهیار",
  "کمک بهیار",
  "خدمات",
] as const;

const nationalIdLengthMessage = "کد ملی باید ۱۰ رقم باشد.";
export const nationalIdInput = z.string({ error: nationalIdLengthMessage }).trim().transform(normalizeDigits)
  .pipe(z.string().regex(/^(?:\d{10})?$/, nationalIdLengthMessage))
  .superRefine((value, ctx) => {
    if (!value) return;
    if (/^(\d)\1{9}$/.test(value)) {
      ctx.addIssue({ code: "custom", message: "کد ملی نمی‌تواند از ۱۰ رقم یکسان تشکیل شود." });
      return;
    }
    const sum = Array.from(value.slice(0, 9)).reduce((total, digit, i) => total + Number(digit) * (10 - i), 0);
    const remainder = sum % 11;
    const checkDigit = remainder < 2 ? remainder : 11 - remainder;
    if (Number(value[9]) !== checkDigit) {
      ctx.addIssue({ code: "custom", message: "رقم کنترل کد ملی معتبر نیست." });
    }
  })
  .transform((value) => value || null);

export const monthlyWorkingHoursInput = z.string({ error: "ساعات موظفی معتبر نیست." })
  .trim().transform((value) => normalizeDigits(value).replace("٫", "."))
  .pipe(z.string().regex(/^(?:\d{1,4}(?:\.\d{1,2})?)?$/, "ساعات موظفی را با حداکثر دو رقم اعشار وارد کنید."))
  .transform((value) => value || null);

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

export const personnelProfileInput = z.object({
  firstName: required("نام", 80),
  lastName: required("نام خانوادگی", 100),
  jobTitle: z.enum(jobTitles, { error: "سمت را از فهرست انتخاب کنید." }),
  professionalLicenseNumber: optional("کد نظام", 64),
  nationalId: nationalIdInput,
  dateOfBirth: birthDate,
  yearsOfExperience: z.string({ error: "سابقهٔ کار معتبر نیست." }).trim().transform(normalizeDigits)
    .pipe(z.string().regex(/^\d{0,10}$/, "سابقهٔ کار را به سال و به‌صورت عدد صحیح وارد کنید."))
    .transform((value) => value ? Number(value) : null)
    .pipe(z.int().max(2147483647, "سابقهٔ کار خارج از بازهٔ مجاز است.").nullable()),
  monthlyWorkingHours: monthlyWorkingHoursInput,
  phoneNumber: z.string({ error: "شماره تماس معتبر نیست." }).trim().pipe(z.union([z.literal(""), phoneNumberInput], {
    error: "شماره تماس معتبر نیست. شمارهٔ ۱۱ رقمی ایران یا شماره با پیش‌شمارهٔ ۹۸ را وارد کنید.",
  })).transform((value) => value || null),
  homeAddress: optional("نشانی منزل", 500),
});

export const employeeNumberInput = required("شمارهٔ پرسنلی", 64);

export const personnelInput = personnelProfileInput.extend({
  username: required("نام کاربری", 128),
  employeeNumber: employeeNumberInput,
  password: newPasswordInput,
});

export function personnelProfileFields(form: FormData) {
  return {
    firstName: form.get("firstName"),
    lastName: form.get("lastName"),
    jobTitle: form.get("jobTitle") ?? "",
    professionalLicenseNumber: form.get("professionalLicenseNumber") ?? "",
    nationalId: form.get("nationalId") ?? "",
    yearsOfExperience: form.get("yearsOfExperience") ?? "",
    monthlyWorkingHours: form.get("monthlyWorkingHours") ?? "",
    phoneNumber: form.get("phoneNumber") ?? "",
    homeAddress: form.get("homeAddress") ?? "",
    dateOfBirth: {
      year: form.get("birthYear") ?? "", month: form.get("birthMonth") ?? "", day: form.get("birthDay") ?? "",
    },
  };
}
