import assert from "node:assert/strict";
import test from "node:test";
import { requestConversationInput, requestMessageBodyLimit, sendRequestMessageInput } from "../src/features/requests/conversation-fields";
import { requestConversationHref } from "../src/features/notifications/message-fields";

const requestId = "9f1ce7b9-a77f-47e1-a07e-84ce0f557ae8";
const messageId = "3a38b67f-70eb-4ceb-bc8f-998d5c1c6990";

test("conversation inputs reject malformed IDs and blank or overlong messages", () => {
  assert.equal(requestConversationInput.safeParse({ requestId }).success, true);
  assert.equal(requestConversationInput.safeParse({ requestId: "not-an-id" }).success, false);
  assert.equal(sendRequestMessageInput.safeParse({ requestId, body: "   " }).success, false);
  assert.equal(sendRequestMessageInput.safeParse({ requestId, body: "م".repeat(requestMessageBodyLimit + 1) }).success, false);
  assert.deepEqual(sendRequestMessageInput.parse({ requestId, body: "  پیام معتبر  " }), { requestId, body: "پیام معتبر" });
});

test("request-message notifications link to the request conversation, not a chat route", () => {
  assert.equal(requestConversationHref({ requestId, requestMessageId: messageId }),
    `/requests?conversation=${requestId}#request-${requestId}`);
  assert.equal(requestConversationHref({ requestId, requestMessageId: null }), null);
});
