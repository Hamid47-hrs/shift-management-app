import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, type TestContext } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadRequestConversation, sendRequestMessage } from "../../src/app/requests/conversation-actions";
import { reviewRequest } from "../../src/app/requests/actions";
import { deletePersonnel } from "../../src/server/staff/delete";
import { listRequests } from "../../src/server/requests/list";
import { notificationPreview } from "../../src/server/notifications/read";
import { RequestConversation } from "../../src/features/requests/request-conversation";
import { MessageRows } from "../../src/features/notifications/messages";
import { RequestStatus } from "../../src/generated/prisma/enums";
import { database } from "../../src/server/db/connection";
import { databaseUrlSchema } from "../../src/lib/config/database";
import { startSession } from "../../src/server/auth/session";
import { withRequest } from "./support/request";

process.env.DATABASE_URL = databaseUrlSchema.parse(process.env.TEST_DATABASE_URL);
const db = database();
after(() => db.$disconnect());

async function fixture(t: TestContext) {
  const suffix = randomUUID();
  const users = await Promise.all(
    (["NURSE", "NURSE", "HEAD_NURSE", "HEAD_NURSE", "ADMIN"] as const).map((role, index) =>
      db.user.create({
        data: {
          username: `conversation-${index}-${suffix}`,
          fullName: `گفت‌وگو ${index}`,
          role,
          passwordHash: "disabled",
        },
      })),
  );
  const [owner, otherOwner, manager, otherManager, admin] = users;
  const requestIds: string[] = [];
  t.after(async () => {
    await db.$transaction(async (tx) => {
      await tx.notification.deleteMany({
        where: {
          OR: [
            { recipientId: { in: users.map(({ id }) => id) } },
            { requestId: { in: requestIds } },
          ],
        },
      });
      await tx.request.deleteMany({ where: { id: { in: requestIds } } });
      await tx.nurse.deleteMany({ where: { userId: { in: users.map(({ id }) => id) } } });
      await tx.session.deleteMany({ where: { userId: { in: users.map(({ id }) => id) } } });
      await tx.user.deleteMany({ where: { id: { in: users.map(({ id }) => id) } } });
    });
  });
  await Promise.all([owner, otherOwner].map((user, index) => db.nurse.create({
    data: { userId: user.id, employeeNumber: `conversation-${index}-${suffix}` },
  })));

  async function createRequest(requester = owner) {
    const request = await db.request.create({
      data: {
        requesterId: requester.id,
        requesterName: requester.fullName,
        requesterRole: "NURSE",
        category: "LEAVE",
        body: "درخواست آزمایشی",
      },
    });
    requestIds.push(request.id);
    return request;
  }

  return { owner, otherOwner, manager, otherManager, admin, createRequest };
}

function asUser<T>(userId: string, run: () => Promise<T>) {
  return withRequest(async () => {
    await startSession(userId);
    return run();
  });
}

test("request conversations are private, request-scoped, ordered, and notify only recipients", async (t) => {
  const { owner, otherOwner, manager, otherManager, admin, createRequest } = await fixture(t);
  const request = await createRequest();
  const otherRequest = await createRequest(otherOwner);
  const unavailable = { ok: false, error: "این گفت‌وگو در دسترس نیست یا اجازهٔ مشاهدهٔ آن را ندارید." };

  assert.deepEqual(await withRequest(() => loadRequestConversation({ requestId: request.id })), {
    ok: false, error: "برای مشاهدهٔ گفت‌وگو وارد حساب کاربری شوید.",
  });
  assert.deepEqual(await withRequest(() => sendRequestMessage({ requestId: request.id, body: "پیام" })), {
    ok: false, error: "برای مشاهدهٔ گفت‌وگو وارد حساب کاربری شوید.",
  });
  assert.deepEqual(await asUser(otherOwner.id, () => loadRequestConversation({ requestId: request.id })), unavailable);
  assert.deepEqual(await asUser(otherOwner.id, () => sendRequestMessage({ requestId: request.id, body: "پیام" })), unavailable);
  assert.deepEqual(await asUser(admin.id, () => loadRequestConversation({ requestId: request.id })), unavailable);
  assert.deepEqual(await asUser(admin.id, () => sendRequestMessage({ requestId: request.id, body: "پیام" })), unavailable);

  const sent = await asUser(owner.id, () => sendRequestMessage({
    requestId: request.id,
    body: "  پیام پرستار  ",
    senderId: otherOwner.id,
  }));
  assert.ok(sent.ok);
  assert.equal(sent.message.body, "پیام پرستار");
  assert.equal(sent.message.mine, true);
  const saved = await db.requestMessage.findUniqueOrThrow({ where: { id: sent.message.id } });
  assert.deepEqual([saved.requestId, saved.senderId], [request.id, owner.id]);

  const headIds = [manager.id, otherManager.id].sort();
  const nurseMessageReceipts = await db.requestMessageRead.findMany({
    where: { messageId: sent.message.id },
    orderBy: { recipientId: "asc" },
  });
  assert.deepEqual(nurseMessageReceipts.map(({ recipientId, readAt }) => [recipientId, readAt]),
    headIds.map((id) => [id, null]));
  const nurseMessageNotifications = await db.notification.findMany({
    where: { requestMessageId: sent.message.id },
    orderBy: { recipientId: "asc" },
  });
  assert.deepEqual(nurseMessageNotifications.map(({ recipientId }) => recipientId), headIds);
  assert.ok(nurseMessageNotifications.every(({ recipientId }) => recipientId !== owner.id));

  const managerRequests = await asUser(manager.id, () => listRequests({}));
  assert.equal(managerRequests.requests.find(({ id }) => id === request.id)?.unreadMessageCount, 1);
  assert.equal((await asUser(manager.id, () => notificationPreview())).unreadCount, 1);
  assert.ok((await db.requestMessageRead.findMany({ where: { messageId: sent.message.id } }))
    .every(({ readAt }) => readAt === null));

  const opened = await asUser(manager.id, () => loadRequestConversation({ requestId: request.id }));
  assert.ok(opened.ok);
  assert.deepEqual(opened.messages.map(({ body }) => body), ["پیام پرستار"]);
  const afterManagerRead = await db.requestMessageRead.findMany({
    where: { messageId: sent.message.id },
    orderBy: { recipientId: "asc" },
  });
  assert.ok(afterManagerRead.find(({ recipientId }) => recipientId === manager.id)?.readAt);
  assert.equal(afterManagerRead.find(({ recipientId }) => recipientId === otherManager.id)?.readAt, null);
  assert.ok((await db.notification.findFirstOrThrow({
    where: { requestMessageId: sent.message.id, recipientId: manager.id },
  })).readAt);
  assert.equal((await db.notification.findFirstOrThrow({
    where: { requestMessageId: sent.message.id, recipientId: otherManager.id },
  })).readAt, null);

  const reply = await asUser(manager.id, () => sendRequestMessage({ requestId: request.id, body: "پاسخ سرپرستار" }));
  assert.ok(reply.ok);
  await Promise.all([
    db.requestMessage.update({
      where: { id: sent.message.id },
      data: { createdAt: new Date("2026-12-01T00:00:00.000Z") },
    }),
    db.requestMessage.update({
      where: { id: reply.message.id },
      data: { createdAt: new Date("2026-12-01T00:00:01.000Z") },
    }),
  ]);
  const replyNotifications = await db.notification.findMany({ where: { requestMessageId: reply.message.id } });
  assert.deepEqual(replyNotifications.map(({ recipientId }) => recipientId), [owner.id]);
  assert.deepEqual(await asUser(manager.id, () => loadRequestConversation({ requestId: otherRequest.id }))
    .then((result) => result.ok && result.messages.map(({ body }) => body)), []);

  const otherMessage = await asUser(otherOwner.id, () => sendRequestMessage({
    requestId: otherRequest.id,
    body: "پیام درخواست دیگر",
  }));
  assert.ok(otherMessage.ok);
  const ownerConversation = await asUser(owner.id, () => loadRequestConversation({ requestId: request.id }));
  assert.ok(ownerConversation.ok);
  assert.deepEqual(ownerConversation.messages.map(({ body }) => body), ["پیام پرستار", "پاسخ سرپرستار"]);
  assert.ok(ownerConversation.messages[0].createdAt <= ownerConversation.messages[1].createdAt);
  const separateConversation = await asUser(otherOwner.id, () => loadRequestConversation({ requestId: otherRequest.id }));
  assert.ok(separateConversation.ok);
  assert.deepEqual(separateConversation.messages.map(({ body }) => body), ["پیام درخواست دیگر"]);
  assert.equal((await db.requestMessageRead.findFirstOrThrow({
    where: { messageId: reply.message.id, recipientId: owner.id },
  })).readAt !== null, true);
});

test("approved and rejected requests retain history but reject new messages", async (t) => {
  const { owner, manager, otherManager, createRequest } = await fixture(t);
  for (const [decision, status] of [
    [RequestStatus.APPROVED, RequestStatus.APPROVED],
    [RequestStatus.REJECTED, RequestStatus.REJECTED],
  ] as const) {
    const request = await createRequest();
    const sent = await asUser(owner.id, () => sendRequestMessage({ requestId: request.id, body: "پیام پیش از بررسی" }));
    assert.ok(sent.ok);
    assert.deepEqual(await asUser(manager.id, () => reviewRequest({ id: request.id, decision })), {
      ok: true, message: "نتیجهٔ بررسی ثبت شد.",
    });
    for (const participant of [owner, manager, otherManager]) {
      const history = await asUser(participant.id, () => loadRequestConversation({ requestId: request.id }));
      assert.ok(history.ok);
      assert.equal(history.status, status);
      assert.deepEqual(history.messages.map(({ body }) => body), ["پیام پیش از بررسی"]);
      assert.deepEqual(await asUser(participant.id, () => sendRequestMessage({
        requestId: request.id,
        body: "پیام پس از بررسی",
      })), { ok: false, error: "این درخواست بررسی شده و گفت‌وگو بسته است." });
    }
    assert.equal(await db.requestMessage.count({ where: { requestId: request.id } }), 1);
  }
});

test("deleting requests cascades messages and receipts without affecting other requests or personnel deletion", async (t) => {
  const { owner, otherOwner, manager, createRequest } = await fixture(t);
  const deletedDirectly = await createRequest();
  const preserved = await createRequest();
  const targetPersonnelRequest = await createRequest(otherOwner);
  const directMessage = await asUser(owner.id, () => sendRequestMessage({
    requestId: deletedDirectly.id, body: "حذف مستقیم",
  }));
  const preservedMessage = await asUser(owner.id, () => sendRequestMessage({
    requestId: preserved.id, body: "باقی بماند",
  }));
  const personnelMessage = await asUser(otherOwner.id, () => sendRequestMessage({
    requestId: targetPersonnelRequest.id, body: "حذف همراه پرسنل",
  }));
  assert.ok(directMessage.ok && preservedMessage.ok && personnelMessage.ok);
  if (!directMessage.ok || !preservedMessage.ok || !personnelMessage.ok) {
    assert.fail("test messages should be successfully stored");
  }
  const response = await asUser(manager.id, () => sendRequestMessage({
    requestId: targetPersonnelRequest.id, body: "پاسخ سرپرستار",
  }));
  assert.ok(response.ok);
  await asUser(manager.id, () => loadRequestConversation({ requestId: deletedDirectly.id }));

  await db.request.delete({ where: { id: deletedDirectly.id } });
  assert.equal(await db.requestMessage.count({ where: { id: directMessage.message.id } }), 0);
  assert.equal(await db.requestMessageRead.count({ where: { messageId: directMessage.message.id } }), 0);
  assert.equal(await db.notification.count({ where: { requestMessageId: directMessage.message.id } }), 0);
  assert.equal(await db.requestMessage.count({ where: { id: preservedMessage.message.id } }), 1);

  const deleted = await asUser(manager.id, () => deletePersonnel(otherOwner.id));
  assert.deepEqual(deleted, { ok: true });
  assert.equal(await db.request.findUnique({ where: { id: targetPersonnelRequest.id } }), null);
  assert.equal(await db.requestMessage.count({ where: { requestId: targetPersonnelRequest.id } }), 0);
  assert.equal(await db.requestMessageRead.count({ where: { messageId: personnelMessage.message.id } }), 0);
  assert.equal(await db.notification.count({ where: { requestId: targetPersonnelRequest.id } }), 0);
  assert.equal(await db.requestMessage.count({ where: { requestId: preserved.id } }), 1);
  assert.ok(await db.request.findUnique({ where: { id: preserved.id } }));
  assert.deepEqual((await asUser(owner.id, () => loadRequestConversation({ requestId: preserved.id })))
    .ok, true);
});

test("conversation UI stays inline and message notifications open the request card", async () => {
  const requestId = "9f1ce7b9-a77f-47e1-a07e-84ce0f557ae8";
  const messageId = "3a38b67f-70eb-4ceb-bc8f-998d5c1c6990";
  const conversationMarkup = renderToStaticMarkup(createElement(RequestConversation, {
    requestId,
    status: RequestStatus.PENDING,
    unreadCount: 2,
    initiallyOpen: true,
  }));
  assert.match(conversationMarkup, /class="request-conversation"/);
  assert.match(conversationMarkup, /aria-expanded="true"/);
  assert.match(conversationMarkup, /textarea/);
  assert.match(conversationMarkup, /ارسال پیام/);

  const notificationMarkup = renderToStaticMarkup(createElement(MessageRows, {
    messages: [{
      id: "notification-id",
      summary: "پیام جدید",
      createdAt: new Date("2026-12-08T12:00:00Z"),
      requestId,
      requestMessageId: messageId,
    }],
    tab: "unread",
    onOpen: () => {},
  }));
  assert.match(notificationMarkup, new RegExp(`/requests\\?conversation=${requestId}#request-${requestId}`));
  assert.doesNotMatch(notificationMarkup, /href="\/messages\/|href="\/chat/);
});
