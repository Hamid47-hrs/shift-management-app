import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { currentUser } from "@/server/auth/session";
import { database } from "@/server/db/connection";

const personnelId = z.uuid();

export type PersonnelDeleteResult = { ok: true } | { ok: false; error: string };

export async function deletePersonnel(input: unknown): Promise<PersonnelDeleteResult> {
  const id = personnelId.safeParse(input);
  if (!id.success) return { ok: false, error: "پرسنل مورد نظر معتبر نیست." };

  try {
    const actor = await currentUser();
    if (!actor) return { ok: false, error: "برای حذف پرسنل وارد حساب کاربری سرپرستار شوید." };
    if (actor.role !== "HEAD_NURSE") {
      return { ok: false, error: "حذف پرسنل فقط برای سرپرستار مجاز است." };
    }
    if (actor.id === id.data) {
      return { ok: false, error: "حساب کاربری فعلی قابل حذف نیست." };
    }

    await database().$transaction(async (tx) => {
      const nurse = await tx.nurse.findUnique({
        where: { userId: id.data },
        select: { id: true },
      });
      if (nurse) {
        await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "Nurse" WHERE "id" = ${nurse.id}::uuid FOR UPDATE
        `;
      }
      await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "User" WHERE "id" = ${id.data}::uuid FOR UPDATE
      `;

      const target = await tx.user.findUnique({
        where: { id: id.data },
        select: { id: true, role: true, nurse: { select: { id: true } } },
      });
      if (!target) throw new PersonnelDeleteConflict("پرسنل مورد نظر پیدا نشد.");
      if (target.role !== "NURSE") {
        throw new PersonnelDeleteConflict("حساب‌های مدیر، سرپرستار و سایر حساب‌های حفاظت‌شده قابل حذف نیستند.");
      }

      await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Request"
        WHERE "requesterId" = ${target.id}::uuid OR "reviewerId" = ${target.id}::uuid
        ORDER BY "id" FOR UPDATE
      `;

      const targetRequests = await tx.request.findMany({
        where: { requesterId: target.id },
        select: { id: true },
      });
      const requestIds = targetRequests.map(({ id: requestId }) => requestId);
      await tx.notification.deleteMany({
        where: {
          OR: [
            { recipientId: target.id },
            ...(requestIds.length ? [{ requestId: { in: requestIds } }] : []),
          ],
        },
      });
      await tx.request.updateMany({
        where: { reviewerId: target.id },
        data: { reviewerId: null },
      });
      await tx.request.deleteMany({ where: { requesterId: target.id } });

      if (target.nurse) {
        await tx.shiftAssignment.deleteMany({ where: { nurseId: target.nurse.id } });
        await tx.nurse.delete({ where: { id: target.nurse.id } });
      }
      await tx.personnelPhoto.deleteMany({ where: { userId: target.id } });
      await tx.session.deleteMany({ where: { userId: target.id } });
      await tx.user.delete({ where: { id: target.id } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof PersonnelDeleteConflict) return { ok: false, error: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2003", "P2025"].includes(error.code)) {
      return { ok: false, error: "پرسنل هم‌زمان تغییر کرده است. صفحه را دوباره باز کنید." };
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return { ok: false, error: "حذف هم‌زمان انجام نشد. دوباره تلاش کنید." };
    }
    return { ok: false, error: "حذف پرسنل ممکن نشد. دوباره تلاش کنید." };
  }

  revalidatePath("/staff");
  revalidatePath("/");
  revalidatePath("/requests");
  revalidatePath("/messages");
  revalidatePath("/personal-information");
  return { ok: true };
}

class PersonnelDeleteConflict extends Error {}
