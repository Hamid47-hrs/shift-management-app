import { z } from "zod";
import type { Notification } from "@/generated/prisma/client";

export const messageTab = z.enum(["unread", "read", "deleted"]);
export type MessageTab = z.output<typeof messageTab>;
export type MessageSummary = Pick<Notification, "id" | "summary" | "createdAt" | "requestId" | "requestMessageId">;

export function requestConversationHref(message: Pick<MessageSummary, "requestId" | "requestMessageId">) {
  if (!message.requestId || !message.requestMessageId) return null;
  return `/requests?conversation=${encodeURIComponent(message.requestId)}#request-${message.requestId}`;
}

export const messageId = z.uuid();
export const messageChange = z.object({
  id: messageId,
  action: z.enum(["read", "delete", "restore"]),
});
export type MessageAction = z.output<typeof messageChange>["action"];
