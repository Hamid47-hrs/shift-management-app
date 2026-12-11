import "server-only";
import { createHash } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";

const maximumAttempts = 10;
const storedAttemptLimit = maximumAttempts + 1;

function loginKey(username: string) {
  return createHash("sha256").update(username.normalize("NFKC").toLowerCase()).digest("hex");
}

export async function consumeLoginAttempt(db: PrismaClient, username: string) {
  const keyHash = loginKey(username);
  await db.$executeRaw`
    DELETE FROM "LoginAttempt"
    WHERE "windowStartedAt" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
  `;
  const rows = await db.$queryRaw<{ attempts: number }[]>`
    INSERT INTO "LoginAttempt" ("keyHash", "windowStartedAt", "attempts")
    VALUES (${keyHash}, CURRENT_TIMESTAMP, 1)
    ON CONFLICT ("keyHash") DO UPDATE SET
      "windowStartedAt" = CASE
        WHEN "LoginAttempt"."windowStartedAt" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
          THEN CURRENT_TIMESTAMP
        ELSE "LoginAttempt"."windowStartedAt"
      END,
      "attempts" = CASE
        WHEN "LoginAttempt"."windowStartedAt" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
          THEN 1
        ELSE LEAST("LoginAttempt"."attempts" + 1, ${storedAttemptLimit})
      END
    RETURNING "attempts"
  `;
  if (rows.length !== 1) throw new Error("Login attempt rate limit did not return a counter.");
  return rows[0].attempts <= maximumAttempts;
}

export async function clearLoginAttempts(db: PrismaClient, username: string) {
  await db.loginAttempt.deleteMany({ where: { keyHash: loginKey(username) } });
}
