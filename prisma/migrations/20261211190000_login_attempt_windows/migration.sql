BEGIN;

CREATE TABLE "LoginAttempt" (
    "keyHash" CHAR(64) NOT NULL,
    "windowStartedAt" TIMESTAMPTZ(3) NOT NULL,
    "attempts" INTEGER NOT NULL,

    CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("keyHash"),
    CONSTRAINT "LoginAttempt_attempts_check" CHECK ("attempts" BETWEEN 1 AND 11)
);

CREATE INDEX "LoginAttempt_windowStartedAt_idx" ON "LoginAttempt"("windowStartedAt");

COMMIT;
