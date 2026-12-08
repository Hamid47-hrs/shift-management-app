"use server";

import { revalidatePath } from "next/cache";
import {
  requestConversationInput,
  sendRequestMessageInput,
  type RequestConversationMessage,
} from "@/features/requests/conversation-fields";
import { UserRole } from "@/generated/prisma/enums";
import { currentUser } from "@/server/auth/session";
import { database } from "@/server/db/connection";
import { readRequestConversation, writeRequestMessage } from "@/server/requests/conversation";

const signInMessage = "برای مشاهدهٔ گفت‌وگو وارد حساب کاربری شوید.";
const unavailable = "این گفت‌وگو در دسترس نیست یا اجازهٔ مشاهدهٔ آن را ندارید.";
type Failure = { ok: false; error: string };

function canUseConversation(role: UserRole) {
  return role === UserRole.NURSE || role === UserRole.HEAD_NURSE;
}

export async function loadRequestConversation(input: unknown) {
  try {
    const user = await currentUser();
    if (!user) return { ok: false as const, error: signInMessage };
    if (!canUseConversation(user.role)) return { ok: false as const, error: unavailable };
    const parsed = requestConversationInput.safeParse(input);
    if (!parsed.success) return { ok: false as const, error: unavailable };
    const conversation = await readRequestConversation(database(), user, parsed.data.requestId);
    if (!conversation) return { ok: false as const, error: unavailable };
    if (conversation.notificationsRead) {
      revalidatePath("/");
      revalidatePath("/requests");
      revalidatePath("/messages");
    }
    return {
      ok: true as const,
      status: conversation.status,
      messages: conversation.messages,
    };
  } catch {
    return { ok: false as const, error: "گفت‌وگو بارگذاری نشد. دوباره تلاش کنید." };
  }
}

export async function sendRequestMessage(input: unknown): Promise<{ ok: true; message: RequestConversationMessage } | Failure> {
  try {
    const user = await currentUser();
    if (!user) return { ok: false, error: signInMessage };
    if (!canUseConversation(user.role)) return { ok: false, error: unavailable };
    const parsed = sendRequestMessageInput.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "متن پیام را بررسی کنید." };
    const result = await writeRequestMessage(database(), user, parsed.data.requestId, parsed.data.body);
    if (!result.ok) {
      if (result.reason === "closed") return { ok: false, error: "این درخواست بررسی شده و گفت‌وگو بسته است." };
      if (result.reason === "no-reviewer") return { ok: false, error: "در حال حاضر سرپرستاری برای دریافت پیام در دسترس نیست." };
      return { ok: false, error: unavailable };
    }
    revalidatePath("/");
    revalidatePath("/requests");
    revalidatePath("/messages");
    return result;
  } catch {
    return { ok: false, error: "ارسال پیام ممکن نشد. دوباره تلاش کنید." };
  }
}
