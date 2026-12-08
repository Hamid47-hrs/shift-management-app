BEGIN;

CREATE TABLE "RequestMessage" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "requestId" UUID NOT NULL,
    "senderId" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequestMessage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RequestMessageRead" (
    "messageId" UUID NOT NULL,
    "recipientId" UUID NOT NULL,
    "readAt" TIMESTAMPTZ(3),

    CONSTRAINT "RequestMessageRead_pkey" PRIMARY KEY ("messageId", "recipientId")
);

ALTER TABLE "Notification"
    ADD COLUMN "requestMessageId" UUID;

CREATE INDEX "RequestMessage_requestId_createdAt_id_idx"
    ON "RequestMessage"("requestId", "createdAt", "id");
CREATE INDEX "RequestMessage_senderId_createdAt_idx"
    ON "RequestMessage"("senderId", "createdAt");
CREATE INDEX "RequestMessageRead_recipientId_readAt_idx"
    ON "RequestMessageRead"("recipientId", "readAt");
CREATE INDEX "Notification_requestMessageId_idx"
    ON "Notification"("requestMessageId");

ALTER TABLE "RequestMessage"
    ADD CONSTRAINT "RequestMessage_requestId_fkey"
        FOREIGN KEY ("requestId") REFERENCES "Request"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "RequestMessage_senderId_fkey"
        FOREIGN KEY ("senderId") REFERENCES "User"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RequestMessageRead"
    ADD CONSTRAINT "RequestMessageRead_messageId_fkey"
        FOREIGN KEY ("messageId") REFERENCES "RequestMessage"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "RequestMessageRead_recipientId_fkey"
        FOREIGN KEY ("recipientId") REFERENCES "User"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Notification"
    ADD CONSTRAINT "Notification_requestMessageId_fkey"
        FOREIGN KEY ("requestMessageId") REFERENCES "RequestMessage"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
