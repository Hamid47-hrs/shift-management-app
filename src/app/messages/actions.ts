"use server";

import { revalidatePath } from "next/cache";
import { messageChange, messageId, type MessageSummary } from "@/features/notifications/message-fields";
import { currentUser } from "@/server/auth/session";
import { database } from "@/server/db/connection";

const signInMessage = "برای مشاهدهٔ پیام‌ها وارد حساب کاربری شوید.";
const unavailable = "این پیام در دسترس نیست یا وضعیت آن تغییر کرده است.";
type Failure = { ok: false; error: string };
type MessageResult = { ok: true; message: MessageSummary & { body: string; unread: boolean } } | Failure;
type ChangeResult = { ok: true } | Failure;

export async function openMessage(input: unknown): Promise<MessageResult> {
  try {
    const user = await currentUser();
    if (!user) return { ok: false, error: signInMessage };
    const id = messageId.safeParse(input);
    if (!id.success) return { ok: false, error: unavailable };
    const row = await database().notification.findUnique({
      where: { id: id.data, recipientId: user.id },
      select: {
        id: true,
        summary: true,
        body: true,
        createdAt: true,
        requestId: true,
        requestMessageId: true,
        readAt: true,
        deletedAt: true,
      },
    });
    if (!row) return { ok: false, error: unavailable };
    const { readAt, deletedAt, ...message } = row;
    return { ok: true, message: { ...message, unread: !readAt && !deletedAt } };
  } catch {
    return { ok: false, error: "باز کردن پیام ممکن نشد. دوباره تلاش کنید." };
  }
}

export async function changeMessage(input: unknown): Promise<ChangeResult> {
  let count: number;
  try {
    const user = await currentUser();
    if (!user) return { ok: false, error: signInMessage };
    const parsed = messageChange.safeParse(input);
    if (!parsed.success) return { ok: false, error: unavailable };
    const { id, action } = parsed.data;
    const where = { id, recipientId: user.id };
    const notifications = database().notification;
    if (action === "read") {
      ({ count } = await notifications.updateMany({
        where: { ...where, readAt: null, deletedAt: null }, data: { readAt: new Date() },
      }));
    } else if (action === "delete") {
      ({ count } = await notifications.updateMany({
        where: { ...where, deletedAt: null }, data: { deletedAt: new Date() },
      }));
    } else {
      ({ count } = await notifications.updateMany({
        where: { ...where, deletedAt: { not: null } }, data: { readAt: null, deletedAt: null },
      }));
    }
  } catch {
    return { ok: false, error: "به‌روزرسانی پیام ممکن نشد. دوباره تلاش کنید." };
  }

  // These pages render the same recipient-scoped badge.
  revalidatePath("/");
  revalidatePath("/requests");
  revalidatePath("/messages");
  return count ? { ok: true } : { ok: false, error: unavailable };
}
