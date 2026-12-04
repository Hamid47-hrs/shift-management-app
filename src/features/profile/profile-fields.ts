import { z } from "zod";

export const passwordLengthLimit = 128;
export const passwordRequirements = [
  { label: "حداقل ۱۲ نویسه", met: (value: string) => value.length >= 12 },
  { label: "حداقل یک حرف بزرگ", met: (value: string) => /\p{Lu}/u.test(value) },
  { label: "حداقل یک حرف کوچک", met: (value: string) => /\p{Ll}/u.test(value) },
  { label: "حداقل یک رقم", met: (value: string) => /\p{Nd}/u.test(value) },
  { label: "حداقل یک نشانهٔ ویژه", met: (value: string) => /[\p{P}\p{S}]/u.test(value) },
];

export function normalizeDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06F0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
}

function normalizePhone(value: string) {
  return normalizeDigits(value)
    .replace(/[\s()-]/g, "")
    .replace(/^(?:\+98|0098)/, "0");
}

const invalidPhone = "شماره تماس معتبر نیست. شمارهٔ ۱۱ رقمی ایران یا شماره با پیش‌شمارهٔ ۹۸ را وارد کنید.";
export const phoneNumberInput = z.string({ error: invalidPhone }).max(40, invalidPhone)
  .transform(normalizePhone).pipe(z.string().regex(/^0[1-9]\d{9}$/, invalidPhone));

export const phoneInput = z.object({
  phone: phoneNumberInput,
  confirmed: z.literal("on", { error: "شمارهٔ جدید را تأیید کنید." }),
});

const passwordTooLong = "رمز عبور باید حداکثر ۱۲۸ نویسه باشد.";
export const newPasswordInput = z.object({
  newPassword: z.string({ error: "رمز عبور جدید را وارد کنید." }).max(passwordLengthLimit, passwordTooLong)
    .refine((value) => passwordRequirements.every(({ met }) => met(value)), "رمز جدید باید همهٔ شرایط فهرست را داشته باشد."),
  confirmation: z.string({ error: "رمز عبور جدید را دوباره وارد کنید." }).max(passwordLengthLimit, passwordTooLong),
}).refine(({ newPassword, confirmation }) => newPassword === confirmation, {
  path: ["confirmation"], error: "تکرار رمز عبور با رمز جدید مطابقت ندارد.",
});

export const passwordInput = newPasswordInput.safeExtend({
  currentPassword: z.string({ error: "رمز عبور فعلی را وارد کنید." })
    .min(1, "رمز عبور فعلی را وارد کنید.").max(passwordLengthLimit, passwordTooLong),
});
