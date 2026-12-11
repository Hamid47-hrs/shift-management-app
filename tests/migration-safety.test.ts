import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(new URL(
  "../prisma/migrations/20261208205000_remove_off_add_long/migration.sql",
  import.meta.url,
), "utf8");
const conversationMigration = readFileSync(new URL(
  "../prisma/migrations/20261208212100_request_conversations/migration.sql",
  import.meta.url,
), "utf8");
const loginAttemptMigration = readFileSync(new URL(
  "../prisma/migrations/20261211190000_login_attempt_windows/migration.sql",
  import.meta.url,
), "utf8");

test("shift migration removes only OFF assignments and preserves remaining shift values", () => {
  assert.match(migration, /BEGIN;/);
  assert.match(migration, /DELETE FROM "ShiftAssignment"\s+WHERE "shiftType" = 'OFF';/);
  assert.match(migration, /CREATE TYPE "ShiftType_new" AS ENUM \('DAY', 'EVENING', 'NIGHT', 'LONG', 'LEAVE'\);/);
  assert.match(migration, /USING \("shiftType"::text::"ShiftType_new"\)/);
  assert.match(migration, /ALTER TYPE "ShiftType_new" RENAME TO "ShiftType";/);
  assert.match(migration, /COMMIT;/);
  assert.doesNotMatch(migration, /DELETE FROM "(?!ShiftAssignment")|DROP TABLE|TRUNCATE|CASCADE/);
});

test("request conversation migration uses cascading ownership and adds only nullable notification metadata", () => {
  assert.match(conversationMigration, /BEGIN;/);
  assert.match(conversationMigration, /"requestId" UUID NOT NULL/);
  assert.match(conversationMigration, /"senderId" UUID NOT NULL/);
  assert.match(conversationMigration, /FOREIGN KEY \("requestId"\) REFERENCES "Request"\("id"\)\s+ON DELETE CASCADE/);
  assert.match(conversationMigration, /FOREIGN KEY \("messageId"\) REFERENCES "RequestMessage"\("id"\)\s+ON DELETE CASCADE/);
  assert.match(conversationMigration, /ADD COLUMN "requestMessageId" UUID;/);
  assert.doesNotMatch(conversationMigration, /DELETE FROM|DROP TABLE|TRUNCATE/);
  assert.match(conversationMigration, /COMMIT;/);
});

test("login-attempt migration stores only a bounded hashed-username counter", () => {
  assert.match(loginAttemptMigration, /BEGIN;/);
  assert.match(loginAttemptMigration, /"keyHash" CHAR\(64\) NOT NULL/);
  assert.match(loginAttemptMigration, /"windowStartedAt" TIMESTAMPTZ\(3\) NOT NULL/);
  assert.match(loginAttemptMigration, /"attempts" BETWEEN 1 AND 11/);
  assert.match(loginAttemptMigration, /CREATE INDEX "LoginAttempt_windowStartedAt_idx"/);
  assert.doesNotMatch(loginAttemptMigration, /FOREIGN KEY|DROP TABLE|DELETE FROM|TRUNCATE/);
  assert.match(loginAttemptMigration, /COMMIT;/);
});
