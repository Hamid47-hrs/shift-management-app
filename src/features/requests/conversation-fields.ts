import { z } from "zod";
import type { RequestStatus, UserRole } from "@/generated/prisma/enums";

export const requestMessageBodyLimit = 2000;

export const requestConversationInput = z.object({
  requestId: z.uuid(),
});

export const sendRequestMessageInput = requestConversationInput.extend({
  body: z.string({ error: "متن پیام را وارد کنید." })
    .trim()
    .min(1, "متن پیام را وارد کنید.")
    .max(requestMessageBodyLimit, "پیام باید حداکثر ۲۰۰۰ نویسه باشد."),
});

export type RequestConversationMessage = {
  id: string;
  body: string;
  senderName: string;
  senderRole: UserRole;
  createdAt: Date;
  mine: boolean;
};

export type RequestConversationStatus = RequestStatus;
