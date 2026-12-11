import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test, { after, type TestContext } from "node:test";
import { signIn } from "../../src/app/sign-in/actions";
import { databaseUrlSchema } from "../../src/lib/config/database";
import { hashPassword } from "../../src/server/auth/password";
import { consumeLoginAttempt } from "../../src/server/auth/login-rate-limit";
import { database } from "../../src/server/db/connection";
import { withRequest } from "./support/request";

process.env.DATABASE_URL = databaseUrlSchema.parse(process.env.TEST_DATABASE_URL);
const db = database();
after(() => db.$disconnect());

const password = "Login-test-password1!";
const invalidCredentials = "نام کاربری یا گذرواژه درست نیست.";

function form(username: string, submittedPassword: string) {
  const data = new FormData();
  data.set("username", username);
  data.set("password", submittedPassword);
  return data;
}

function redirectTo(path: string) {
  return (error: unknown) =>
    error instanceof Error &&
    error.message === "NEXT_REDIRECT" &&
    "digest" in error &&
    typeof error.digest === "string" &&
    error.digest.split(";")[2] === path;
}

test("sign-in throttles by hashed username across requests and permits login after the window", async (t: TestContext) => {
  const username = `login-limit-${randomUUID()}`;
  const keyHash = createHash("sha256").update(username.normalize("NFKC").toLowerCase()).digest("hex");
  const account = await db.user.create({
    data: {
      username,
      fullName: "Rate Limit Test",
      role: "NURSE",
      passwordHash: await hashPassword(password),
    },
  });
  t.after(async () => {
    await db.loginAttempt.deleteMany({ where: { keyHash } });
    await db.user.delete({ where: { id: account.id } });
  });

  for (let attempt = 0; attempt < 10; attempt++) {
    assert.equal(
      await withRequest(() => signIn("", form(username, "Wrong-login-password1!"))),
      invalidCredentials,
    );
  }
  assert.equal(await withRequest(() => signIn("", form(username, password))), invalidCredentials);
  assert.equal((await db.loginAttempt.findUniqueOrThrow({ where: { keyHash } })).attempts, 11);

  await db.loginAttempt.update({
    where: { keyHash },
    data: { windowStartedAt: new Date(Date.now() - 16 * 60 * 1000) },
  });
  const parallelAttempts = await Promise.all(
    Array.from({ length: 12 }, () => consumeLoginAttempt(db, username)),
  );
  assert.equal(parallelAttempts.filter(Boolean).length, 10);
  assert.equal((await db.loginAttempt.findUniqueOrThrow({ where: { keyHash } })).attempts, 11);

  await db.loginAttempt.update({
    where: { keyHash },
    data: { windowStartedAt: new Date(Date.now() - 16 * 60 * 1000) },
  });
  await withRequest(() => assert.rejects(signIn("", form(username, password)), redirectTo("/")));
  assert.equal(await db.loginAttempt.findUnique({ where: { keyHash } }), null);
});
