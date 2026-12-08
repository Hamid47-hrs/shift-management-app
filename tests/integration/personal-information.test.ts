import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, type TestContext } from "node:test";
import { changePassword, changePhoneNumber } from "../../src/app/personal-information/actions";
import { signIn } from "../../src/app/sign-in/actions";
import { databaseUrlSchema } from "../../src/lib/config/database";
import { hashPassword, verifyPassword } from "../../src/server/auth/password";
import { currentUser, startSession } from "../../src/server/auth/session";
import { database } from "../../src/server/db/connection";
import { readOwnProfile } from "../../src/server/profile/read";
import { withRequest } from "./support/request";

process.env.DATABASE_URL = databaseUrlSchema.parse(process.env.TEST_DATABASE_URL);
const db = database();
after(() => db.$disconnect());

const oldPassword = "Old-test-password1!";
const newPassword = "New-test-password2!";

async function accounts(t: TestContext) {
  const prefix = `personnel-${randomUUID()}`;
  t.after(async () => { await db.user.deleteMany({ where: { username: { startsWith: prefix } } }); });
  const passwordHash = await hashPassword(oldPassword);
  const [nurse, admin] = await Promise.all((["NURSE", "ADMIN"] as const).map((role) => db.user.create({
    data: {
      username: `${prefix}-${role}`, role, fullName: `Test ${role}`, passwordHash,
      jobTitle: role === "NURSE" ? "کمک‌پرستار" : "بهیار",
      phoneNumber: role === "NURSE" ? "09123456789" : "09876543210",
      ...(role === "NURSE" && {
        firstName: "نام آزمایشی", lastName: "نام خانوادگی آزمایشی", nationalId: "0012345678",
        professionalLicenseNumber: "0123", dateOfBirth: new Date("1995-02-17"), yearsOfExperience: 3,
        monthlyWorkingHours: "176.5", homeAddress: "نشانی آزمایشی",
      }),
    },
  })));
  return { nurse, admin };
}

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

function redirectTo(path: string) {
  return (error: unknown) => error instanceof Error && error.message === "NEXT_REDIRECT" &&
    "digest" in error && typeof error.digest === "string" && error.digest.split(";")[2] === path;
}

test("personal information requires a live session and returns only that account's profile fields", async (t) => {
  const { nurse, admin } = await accounts(t);
  await withRequest(() => assert.rejects(readOwnProfile(), redirectTo("/sign-in")));
  for (const user of [nurse, admin]) {
    await withRequest(async () => {
      await startSession(user.id);
      const profile = await readOwnProfile();
      const sessionUser = await currentUser();
      assert.equal(profile.fullName, user.fullName);
      assert.equal(profile.role, user.role);
      assert.equal(profile.jobTitle, user.jobTitle);
      assert.equal(sessionUser?.jobTitle, user.jobTitle);
      assert.equal(profile.phoneNumber, user.phoneNumber);
      assert.equal(profile.nationalId, user.nationalId);
      assert.equal(profile.professionalLicenseNumber, user.professionalLicenseNumber);
      assert.equal(profile.monthlyWorkingHours?.toString() ?? null, user.monthlyWorkingHours?.toString() ?? null);
      assert.ok(!("passwordHash" in profile) && !("username" in profile) && !("id" in profile));
    });
  }
});

test("phone updates require confirmation, normalize Iranian numbers and use the session owner", async (t) => {
  const { nurse, admin } = await accounts(t);
  const change = { phone: "+۹۸ ۹۱۲-۱۲۳-۴۵۶۷", confirmed: "on", userId: admin.id };
  assert.equal((await withRequest(() => changePhoneNumber(form(change)))).ok, false);
  await withRequest(async ({ invalidatedPaths }) => {
    await startSession(nurse.id);
    assert.equal((await changePhoneNumber(form({ phone: change.phone }))).ok, false);
    assert.equal((await changePhoneNumber(form({ ...change, phone: "09hello" }))).ok, false);
    assert.equal((await readOwnProfile()).phoneNumber, nurse.phoneNumber);
    assert.deepEqual(invalidatedPaths, []);
    assert.deepEqual(await changePhoneNumber(form(change)), { ok: true });
    assert.equal((await readOwnProfile()).phoneNumber, "09121234567");
    assert.deepEqual(invalidatedPaths, ["/personal-information"]);
  });
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: admin.id } })).phoneNumber, admin.phoneNumber);
});

test("password changes reject weak, mismatched or incorrect credentials and revoke only the owner's sessions", async (t) => {
  const { nurse, admin } = await accounts(t);
  const payload = { currentPassword: oldPassword, newPassword, confirmation: newPassword, userId: admin.id };
  assert.equal((await withRequest(() => changePassword(null, form(payload)))).ok, false);
  const otherDevice = await withRequest(async ({ cookies }) => {
    await startSession(nurse.id);
    return cookies.get("shift_session")!;
  });
  await withRequest(() => startSession(admin.id));

  await withRequest(async ({ cookies }) => {
    await startSession(nurse.id);
    for (const weak of ["Short1!", "lowercase-long1!", "UPPERCASE-LONG1!", "MissingDigit!", "MissingSymbol1"]) {
      assert.equal((await changePassword(null, form({ ...payload, newPassword: weak, confirmation: weak }))).ok, false);
    }
    assert.equal((await changePassword(null, form({ ...payload, confirmation: oldPassword }))).ok, false);
    assert.equal((await changePassword(null, form({ ...payload, currentPassword: "incorrect" }))).ok, false);
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: nurse.id } })).passwordHash, nurse.passwordHash);
    assert.equal(await db.session.count({ where: { userId: nurse.id } }), 2);

    await assert.rejects(changePassword(null, form(payload)), redirectTo("/sign-in"));
    assert.equal(cookies.has("shift_session"), false);
  });

  await withRequest(async ({ cookies }) => {
    cookies.set("shift_session", otherDevice);
    assert.equal(await currentUser(), null);
  });
  assert.equal(await db.session.count({ where: { userId: nurse.id } }), 0);
  assert.equal(await db.session.count({ where: { userId: admin.id } }), 1);
  const saved = await db.user.findUniqueOrThrow({ where: { id: nurse.id } });
  assert.notEqual(saved.passwordHash, newPassword);
  assert.equal(await verifyPassword(newPassword, saved.passwordHash), true);
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: admin.id } })).passwordHash, admin.passwordHash);

  await withRequest(async () => {
    assert.equal(await signIn("", form({ username: nurse.username, password: oldPassword })), "نام کاربری یا گذرواژه درست نیست.");
    await assert.rejects(signIn("", form({ username: nurse.username, password: newPassword })), redirectTo("/"));
  });
});
