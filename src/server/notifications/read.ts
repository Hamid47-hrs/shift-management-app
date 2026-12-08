import "server-only";
import { redirect } from "next/navigation";
import type { MessageTab } from "@/features/notifications/message-fields";
import { currentUser } from "../auth/session";
import { database } from "../db/connection";

const states = {
  unread: { deletedAt: null, readAt: null },
  read: { deletedAt: null, readAt: { not: null } },
  deleted: { deletedAt: { not: null } },
};
const summary = { id: true, summary: true, createdAt: true, requestId: true, requestMessageId: true } as const;
const newest = [{ createdAt: "desc" }, { id: "desc" }] as const;

export async function notificationPreview() {
  const user = await currentUser();
  if (!user) return { unreadCount: 0, messages: [] };
  const db = database();
  const where = { recipientId: user.id, ...states.unread };
  const [unreadCount, messages] = await db.$transaction([
    db.notification.count({ where }),
    db.notification.findMany({ where, orderBy: [...newest], select: summary, take: 10 }),
  ], { isolationLevel: "RepeatableRead" });
  return { unreadCount, messages };
}

export async function listMessages(tab: MessageTab) {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  const messages = await database().notification.findMany({
    where: { recipientId: user.id, ...states[tab] },
    orderBy: [...newest],
    select: summary,
  });
  return { user, messages };
}
