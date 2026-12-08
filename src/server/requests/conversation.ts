import "server-only";
import { RequestStatus, UserRole } from "@/generated/prisma/enums";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { categoryLabels } from "@/features/requests/request-fields";
import type { RequestConversationMessage } from "@/features/requests/conversation-fields";

type ConversationActor = { id: string; fullName: string; role: UserRole };
type SendOutcome =
  | { ok: true; message: RequestConversationMessage }
  | { ok: false; reason: "unavailable" | "closed" | "no-reviewer" };

async function lockRequest(tx: Prisma.TransactionClient, requestId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Request" WHERE "id" = ${requestId}::uuid FOR UPDATE
  `;
  if (!rows.length) return null;
  return tx.request.findUnique({
    where: { id: requestId },
    select: { id: true, requesterId: true, requesterRole: true, status: true, category: true },
  });
}

function isParticipant(
  request: NonNullable<Awaited<ReturnType<typeof lockRequest>>>,
  actor: ConversationActor,
) {
  return request.requesterRole === UserRole.NURSE &&
    (actor.role === UserRole.HEAD_NURSE || (actor.role === UserRole.NURSE && actor.id === request.requesterId));
}

export async function readRequestConversation(
  db: PrismaClient,
  actor: ConversationActor,
  requestId: string,
) {
  return db.$transaction(async (tx) => {
    const request = await lockRequest(tx, requestId);
    if (!request || !isParticipant(request, actor)) return null;

    const incoming = await tx.requestMessage.findMany({
      where: { requestId, senderId: { not: actor.id } },
      select: { id: true },
    });
    const incomingIds = incoming.map(({ id }) => id);
    let notificationsRead = 0;
    if (incomingIds.length) {
      await tx.requestMessageRead.updateMany({
        where: { messageId: { in: incomingIds }, recipientId: actor.id, readAt: null },
        data: { readAt: new Date() },
      });
      ({ count: notificationsRead } = await tx.notification.updateMany({
        where: {
          requestId,
          requestMessageId: { in: incomingIds },
          recipientId: actor.id,
          readAt: null,
          deletedAt: null,
        },
        data: { readAt: new Date() },
      }));
    }

    const rows = await tx.requestMessage.findMany({
      where: { requestId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        body: true,
        createdAt: true,
        sender: { select: { id: true, fullName: true, role: true } },
      },
    });
    const messages = rows.map(({ sender, ...message }) => ({
      ...message,
      senderName: sender.fullName,
      senderRole: sender.role,
      mine: sender.id === actor.id,
    }));
    return { status: request.status, messages, notificationsRead };
  });
}

export async function writeRequestMessage(
  db: PrismaClient,
  actor: ConversationActor,
  requestId: string,
  body: string,
): Promise<SendOutcome> {
  return db.$transaction(async (tx) => {
    const request = await lockRequest(tx, requestId);
    if (!request || !isParticipant(request, actor)) return { ok: false, reason: "unavailable" };
    if (request.status !== RequestStatus.PENDING) return { ok: false, reason: "closed" };

    const recipients = (actor.role === UserRole.NURSE
      ? await tx.user.findMany({ where: { role: UserRole.HEAD_NURSE }, select: { id: true } })
      : [{ id: request.requesterId }]).filter(({ id }) => id !== actor.id);
    if (!recipients.length) return { ok: false, reason: "no-reviewer" };

    const message = await tx.requestMessage.create({
      data: { requestId, senderId: actor.id, body },
      select: { id: true, body: true, createdAt: true },
    });
    await tx.requestMessageRead.createMany({
      data: recipients.map(({ id }) => ({ messageId: message.id, recipientId: id })),
    });
    const label = categoryLabels[request.category];
    const senderLabel = actor.role === UserRole.HEAD_NURSE ? `سرپرستار ${actor.fullName}` : actor.fullName;
    await tx.notification.createMany({
      data: recipients.map(({ id }) => ({
        recipientId: id,
        requestId,
        requestMessageId: message.id,
        summary: `پیام جدید دربارهٔ درخواست ${label}`,
        body: `${senderLabel} دربارهٔ درخواست ${label} پیام فرستاد. برای مشاهدهٔ گفت‌وگو، درخواست را باز کنید.`,
      })),
    });
    return {
      ok: true,
      message: {
        ...message,
        senderName: actor.fullName,
        senderRole: actor.role,
        mine: true,
      },
    };
  });
}
