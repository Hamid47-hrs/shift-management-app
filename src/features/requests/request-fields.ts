import { z } from "zod";
import { RequestCategory, RequestStatus, UserRole } from "@/generated/prisma/enums";

export const categoryLabels = {
  LEAVE: "مرخصی",
  SHIFT_SWAP: "جابه‌جایی شیفت",
  OVERTIME: "اضافه‌کاری",
  DEPARTMENT_TRANSFER: "انتقال بخش",
} satisfies Record<RequestCategory, string>;

export const statusLabels = {
  PENDING: "در انتظار بررسی",
  APPROVED: "تأیید شده",
  REJECTED: "رد شده",
} satisfies Record<RequestStatus, string>;

export const requesterRoleLabels = {
  NURSE: "پرستار",
  HEAD_NURSE: "سرپرستار",
  ADMIN: "مدیر سامانه",
} satisfies Record<UserRole, string>;

export const requestBodyLimit = 2000;

export const submitRequestInput = z.object({
  category: z.enum(RequestCategory, { error: "نوع درخواست را انتخاب کنید." }),
  body: z.string({ error: "متن درخواست را وارد کنید." }).trim()
    .min(1, "متن درخواست را وارد کنید.")
    .max(requestBodyLimit, "متن درخواست باید حداکثر ۲۰۰۰ نویسه باشد."),
});

export const reviewRequestInput = z.object({
  id: z.uuid(),
  decision: z.enum([RequestStatus.APPROVED, RequestStatus.REJECTED]),
});

export const requestFilters = z.object({
  category: z.enum(RequestCategory).optional().catch(undefined),
  status: z.enum(RequestStatus).optional().catch(undefined),
});

export type RequestFilters = z.output<typeof requestFilters>;
