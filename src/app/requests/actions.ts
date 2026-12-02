"use server";

import { revalidatePath } from "next/cache";
import { RequestStatus, UserRole } from "@/generated/prisma/enums";
import { categoryLabels, reviewRequestInput, submitRequestInput } from "@/features/requests/request-fields";
import { currentUser } from "@/server/auth/session";
import { database } from "@/server/db/connection";

export type RequestResult = { ok: boolean; message: string };

export async function submitRequest(input: unknown): Promise<RequestResult> {
  try {
    const user = await currentUser();
    if (user?.role !== UserRole.NURSE) return { ok: false, message: "برای ثبت درخواست با حساب پرستار وارد شوید." };
    const parsed = submitRequestInput.safeParse(input);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "اطلاعات درخواست را بررسی کنید." };
    const { category, body } = parsed.data;
    const created = await database().$transaction(async (tx) => {
      const reviewers = await tx.user.findMany({ where: { role: UserRole.HEAD_NURSE }, select: { id: true } });
      if (!reviewers.length) return false;
      const request = await tx.request.create({
        data: { requesterId: user.id, requesterName: user.fullName, requesterRole: user.role, category, body },
        select: { id: true },
      });
      const label = categoryLabels[category];
      await tx.notification.createMany({
        data: reviewers.map(({ id }) => ({
          recipientId: id,
          requestId: request.id,
          summary: `درخواست جدید ${label}`,
          body: `${user.fullName} درخواست ${label} ثبت کرده است. برای بررسی به صفحهٔ درخواست‌ها بروید.`,
        })),
      });
      return true;
    });
    if (!created) return { ok: false, message: "در حال حاضر سرپرستاری برای بررسی درخواست در دسترس نیست." };
  } catch {
    return { ok: false, message: "ثبت درخواست ممکن نشد. دوباره تلاش کنید." };
  }
  revalidatePath("/requests");
  return { ok: true, message: "درخواست برای بررسی ثبت شد." };
}

export async function reviewRequest(input: unknown): Promise<RequestResult> {
  let reviewed: boolean;
  try {
    const user = await currentUser();
    if (user?.role !== UserRole.HEAD_NURSE) return { ok: false, message: "بررسی درخواست فقط برای سرپرستار مجاز است." };
    const parsed = reviewRequestInput.safeParse(input);
    if (!parsed.success) return { ok: false, message: "درخواست و نتیجهٔ بررسی را مشخص کنید." };
    const { id, decision } = parsed.data;
    reviewed = await database().$transaction(async (tx) => {
      const [request] = await tx.request.updateManyAndReturn({
        where: { id, status: RequestStatus.PENDING, requesterRole: UserRole.NURSE },
        data: { status: decision, reviewerId: user.id, decidedAt: new Date() },
        select: { requesterId: true, category: true },
      });
      if (!request) return false;
      const label = categoryLabels[request.category];
      const outcome = decision === RequestStatus.APPROVED ? "تأیید شد" : "رد شد";
      await tx.notification.create({
        data: {
          recipientId: request.requesterId,
          requestId: id,
          summary: `درخواست ${label} ${outcome}`,
          body: `درخواست ${label} شما توسط سرپرستار ${outcome}.`,
        },
      });
      return true;
    });
  } catch {
    return { ok: false, message: "ثبت نتیجهٔ بررسی ممکن نشد. دوباره تلاش کنید." };
  }
  revalidatePath("/requests");
  if (!reviewed) return { ok: false, message: "این درخواست قبلاً بررسی شده یا در دسترس نیست." };
  return { ok: true, message: "نتیجهٔ بررسی ثبت شد." };
}
