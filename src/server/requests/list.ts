import "server-only";
import { redirect } from "next/navigation";
import { UserRole } from "@/generated/prisma/enums";
import type { RequestFilters } from "@/features/requests/request-fields";
import { currentUser } from "../auth/session";
import { database } from "../db/connection";

export async function listRequests(filters: RequestFilters) {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (user.role !== UserRole.NURSE && user.role !== UserRole.HEAD_NURSE) redirect("/");

  const requests = await database().request.findMany({
    where: user.role === UserRole.NURSE
      ? { requesterId: user.id }
      : { requesterRole: UserRole.NURSE, ...filters },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true, requesterName: true, requesterRole: true, category: true, body: true, status: true, createdAt: true,
      messages: {
        where: {
          senderId: { not: user.id },
          reads: { some: { recipientId: user.id, readAt: null } },
        },
        select: { id: true },
      },
    },
  });
  return {
    user,
    requests: requests.map(({ messages, ...request }) => ({
      ...request,
      unreadMessageCount: messages.length,
    })),
  };
}
