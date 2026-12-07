import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test, { after, type TestContext } from "node:test";
import sharp from "sharp";
import { changeAssignment, changeStaffAssignment, readStaffAssignment } from "../../src/app/assignment-actions";
import { changeMessage, openMessage } from "../../src/app/messages/actions";
import { reviewRequest, submitRequest } from "../../src/app/requests/actions";
import { signIn } from "../../src/app/sign-in/actions";
import { createPersonnel } from "../../src/app/staff/new/actions";
import { GET as getPersonnelPhoto } from "../../src/app/personal-information/photo/[userId]/route";
import { maxPhotoBytes } from "../../src/features/staff/personnel-fields";
import { hashPassword, verifyPassword } from "../../src/server/auth/password";
import { startSession, endSession } from "../../src/server/auth/session";
import { RequestCategory, type ShiftType } from "../../src/generated/prisma/enums";
import { listRequests } from "../../src/server/requests/list";
import { listMessages, notificationPreview } from "../../src/server/notifications/read";
import { listStaff } from "../../src/server/staff/list";
import { readPersonnelForEdit, updatePersonnel } from "../../src/server/staff/edit";
import { deletePersonnel } from "../../src/server/staff/delete";
import { readMonthlyRoster } from "../../src/server/schedule/month";
import { lockedNightRestMessage } from "../../src/server/schedule/write-assignment";
import { database } from "../../src/server/db/connection";
import { databaseUrlSchema } from "../../src/lib/config/database";
import { currentJalaliMonth, jalaliDayToDatabaseDate, monthCalendar, tehranJalaliDate } from "../../src/lib/calendar/jalali";
import { maxMonthlyWorkingShifts } from "../../src/lib/config/schedule";
import { withRequest } from "./support/request";

// This test file runs in its own Node process. Direct the application's
// lazy Prisma client at the same dedicated database as the fixture setup.
process.env.DATABASE_URL = databaseUrlSchema.parse(process.env.TEST_DATABASE_URL);
const db = database();
after(() => db.$disconnect());

async function fixture(t: TestContext, year: number, ...adjacentYears: number[]) {
  const years = { in: [year, ...adjacentYears] };
  assert.equal(await db.shiftSchedule.count({ where: { year: years } }), 0, "Test years must be unused.");

  const suffix = randomUUID();
  const username = (name: string) => `phase8-${name}-${suffix}`;
  const names = ["manager", "active", "inactive"].map(username);
  const owned = { user: { username: { in: names } } };
  t.after(async () => {
    await db.$transaction([
      db.shiftAssignment.deleteMany({ where: { nurse: owned } }),
      db.nurse.deleteMany({ where: owned }),
      db.user.deleteMany({ where: { username: { in: names } } }),
      db.shiftSchedule.deleteMany({ where: { year: years, assignments: { none: {} } } }),
    ]);
  });

  const manager = await db.user.create({ data: {
    username: names[0], fullName: "Test manager", role: "HEAD_NURSE", passwordHash: "disabled",
  } });
  async function nurse(name: string, isActive: boolean) {
    return db.nurse.create({ data: {
      employeeNumber: username(name), isActive,
      user: { create: { username: username(name), fullName: name, role: "NURSE", passwordHash: "disabled" } },
    } });
  }
  const active = await nurse("active", true);
  const inactive = await nurse("inactive", false);
  const create = {
    kind: "create", nurseId: active.id, date: { year: String(year), month: "1", day: "1" }, shiftType: "OFF",
  };
  return { year, manager, active, inactive, create };
}

test("protected monthly retrieval includes inactive and unassigned nurses and isolates Jalali periods", async (t) => {
  const { year, manager, active, inactive, create } = await fixture(t, 1502);
  await withRequest(async () => {
    await startSession(manager.id);
    assert.deepEqual(await changeAssignment(create), { ok: true });
    assert.deepEqual(await changeAssignment({ ...create, date: { ...create.date, month: "2" }, shiftType: "NIGHT" }), { ok: true });

    const firstDate = jalaliDayToDatabaseDate(year, 1, 1);
    const off = await db.shiftAssignment.findUniqueOrThrow({ where: { nurseId_date: { nurseId: active.id, date: firstDate } } });
    const rows = await readMonthlyRoster(year, 1);
    assert.deepEqual(rows.find((row) => row.id === active.id)?.shifts, {
      [firstDate.toISOString().slice(0, 10)]: { id: off.id, revision: 0, shiftType: "OFF", isNightRestDay: false },
    });
    const inactiveRow = rows.find((row) => row.id === inactive.id);
    assert.equal(inactiveRow?.isActive, false);
    assert.deepEqual(inactiveRow.shifts, {});
    const nextMonth = await readMonthlyRoster(year, 2);
    assert.deepEqual(Object.values(nextMonth.find((row) => row.id === active.id)!.shifts).map((shift) => shift?.shiftType), ["NIGHT", "OFF"]);

    const empty = await readMonthlyRoster(year, 3);
    assert.ok(empty.some((row) => row.id === active.id));
    assert.ok(empty.every((row) => Object.keys(row.shifts).length === 0));
    assert.equal(await db.shiftSchedule.count({ where: { year, month: 3 } }), 0);
  });
});

test("direct schedule reads and actions enforce current role and session lifetime", async (t) => {
  const { year, manager, active, create } = await fixture(t, 1503);
  await withRequest(async ({ cookies, invalidatedPaths }) => {
    await startSession(manager.id);
    assert.deepEqual(await changeAssignment(create), { ok: true });
    const original = await db.shiftAssignment.findFirstOrThrow({ where: { nurseId: active.id } });
    const update = { ...create, kind: "update", id: original.id, revision: 0, shiftType: "DAY" };
    const remove = { kind: "delete", id: original.id, revision: 0 };
    const newShift = { ...create, date: { ...create.date, month: "2" } };
    const denied = { ok: false, message: "برای مدیریت شیفت‌ها باید با حساب مجاز وارد شوید." };

    async function assertDenied() {
      const refreshes = invalidatedPaths.length;
      await assert.rejects(readMonthlyRoster(year, 1), { message: "NEXT_REDIRECT" });
      for (const command of [newShift, update, remove]) {
        assert.deepEqual(await changeAssignment(command), denied);
      }
      assert.equal(invalidatedPaths.length, refreshes);
      assert.deepEqual(await db.shiftAssignment.findUnique({ where: { id: original.id } }), original);
      assert.equal(await db.shiftSchedule.count({ where: { year, month: 2 } }), 0);
    }

    // Change the role while the issued session remains in the browser.
    await db.user.update({ where: { id: manager.id }, data: { role: "NURSE" } });
    await assertDenied();
    await db.user.update({ where: { id: manager.id }, data: { role: "ADMIN" } });
    const token = cookies.get("shift_session")!.value;
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await db.session.update({ where: { tokenHash }, data: { expiresAt: new Date(0) } });
    await assertDenied();

    await startSession(manager.id);
    const freshToken = cookies.get("shift_session")!.value;
    await endSession();
    assert.equal(await db.session.count({ where: { userId: manager.id } }), 0);
    await assertDenied(); // No session cookie.
    cookies.set("shift_session", { value: freshToken });
    await assertDenied(); // A revoked token presented again.

    await startSession(manager.id);
    assert.deepEqual(await changeAssignment({ ...update, date: { ...create.date, month: "13" } }), {
      ok: false, message: "پرستار، تاریخ شمسی و نوع شیفت را بررسی کنید.",
    });
    assert.deepEqual(await changeAssignment(update), { ok: true });
    const rows = await readMonthlyRoster(year, 1);
    const shifts = rows.find((row) => row.id === active.id)!.shifts;
    assert.deepEqual(Object.values(shifts), [{ id: original.id, revision: 1, shiftType: "DAY", isNightRestDay: false }]);
    assert.deepEqual(await changeAssignment({ ...remove, revision: 1 }), { ok: true });
  });
});

test("a PostgreSQL write failure rolls back the destination schedule and returns a safe action result", async (t) => {
  const { year, manager, active, create } = await fixture(t, 1504);
  await withRequest(async ({ invalidatedPaths }) => {
    await startSession(manager.id);
    assert.deepEqual(await changeAssignment(create), { ok: true });
    const existing = await db.shiftAssignment.findFirstOrThrow({ where: { nurseId: active.id } });
    // The next revision increment raises a PostgreSQL integer overflow after
    // the destination schedule has been inserted in the same transaction.
    const original = await db.shiftAssignment.update({
      where: { id: existing.id }, data: { revision: 2147483647 },
    });
    const move = { ...create, kind: "update", id: original.id, revision: original.revision, date: { ...create.date, month: "2" } };
    const result = await changeAssignment(move);
    assert.deepEqual(result, { ok: false, message: "ثبت تغییرات ممکن نشد. دوباره تلاش کنید." });
    assert.deepEqual(invalidatedPaths, ["/", "/staff"]);
    assert.deepEqual(await db.shiftAssignment.findUnique({ where: { id: original.id } }), original);
    assert.equal(await db.shiftSchedule.count({ where: { year, month: 2 } }), 0);

    await db.shiftAssignment.update({ where: { id: original.id }, data: { revision: 0 } });
    assert.deepEqual(await changeAssignment({ ...move, revision: 0 }), { ok: true });
    assert.deepEqual(invalidatedPaths, ["/", "/staff", "/", "/staff"]);
    assert.equal(await db.shiftAssignment.count({ where: { nurseId: active.id, schedule: { year, month: 2 } } }), 1);
  });
});

function createShift(nurseId: string, year: number, month: number, day: number, shiftType: ShiftType) {
  return { kind: "create", nurseId, date: { year: String(year), month: String(month), day: String(day) }, shiftType };
}

async function seed23WorkingShifts(nurseId: string, year: number) {
  const schedule = await db.shiftSchedule.create({ data: { year, month: 1 } });
  const data = Array.from({ length: 23 }, (_, index) => {
    const day = index + 1;
    const shiftType: ShiftType = "DAY";
    return { nurseId, scheduleId: schedule.id, date: jalaliDayToDatabaseDate(year, 1, day), shiftType };
  });
  await db.shiftAssignment.createMany({ data });
}

const monthlyLimit = { ok: false, message: "این پرستار در یک ماه شمسی نمی‌تواند بیش از ۲۴ شیفت کاری داشته باشد." };
const nightInterval = { ok: false, message: "بین دو شیفت شب این پرستار باید دست‌کم دو روز کامل فاصله باشد." };

test("the Jalali monthly cap counts working shifts once on creates, edits and transfers", async (t) => {
  const { year, manager, active, inactive } = await fixture(t, 1505);
  const other = await db.nurse.update({ where: { id: inactive.id }, data: { isActive: true } });
  await seed23WorkingShifts(active.id, year);
  const snapshot = () => db.shiftAssignment.findMany({
    where: { nurseId: { in: [active.id, other.id] } }, orderBy: { id: "asc" },
  });
  await withRequest(async () => {
    await startSession(manager.id);
    const shift = (day: number, type: ShiftType) => createShift(active.id, year, 1, day, type);
    assert.deepEqual(await changeAssignment(shift(24, "OFF")), { ok: true });
    assert.deepEqual(await changeAssignment(shift(28, "LEAVE")), { ok: true });
    assert.deepEqual(await changeAssignment(shift(25, "EVENING")), { ok: true });
    assert.deepEqual(await changeAssignment(createShift(active.id, year, 2, 1, "NIGHT")), { ok: true });

    const atLimit = await snapshot();
    assert.deepEqual(await changeAssignment(shift(30, "DAY")), monthlyLimit);
    assert.deepEqual(await snapshot(), atLimit);
    const evening = atLimit.find((row) => row.shiftType === "EVENING")!;
    const edit = { ...shift(25, "DAY"), kind: "update", id: evening.id, revision: evening.revision };
    assert.deepEqual(await changeAssignment(edit), { ok: true });

    const source = createShift(other.id, year, 2, 1, "DAY");
    assert.deepEqual(await changeAssignment(source), { ok: true });
    const beforeMove = await snapshot();
    const incoming = beforeMove.find((row) => row.nurseId === other.id)!;
    const transfer = { ...shift(30, "DAY"), kind: "update", id: incoming.id, revision: incoming.revision };
    assert.deepEqual(await changeAssignment(transfer), monthlyLimit);
    assert.deepEqual(await snapshot(), beforeMove);

    // Moving a working shift out frees exactly one place in the destination month of the incoming transfer.
    const outgoing = { ...createShift(other.id, year, 2, 2, "DAY"), kind: "update", id: evening.id, revision: 1 };
    assert.deepEqual(await changeAssignment(outgoing), { ok: true });
    assert.deepEqual(await changeAssignment(transfer), { ok: true });
    assert.deepEqual(await changeAssignment(shift(31, "DAY")), monthlyLimit);
  });
});

test("NIGHT assigns a locked OFF day and releases it when edited, moved, or deleted", async (t) => {
  const { year, manager, active } = await fixture(t, 1506, 1507);
  const shift = (month: number, day: number, type: ShiftType) => createShift(active.id, year, month, day, type);
  await withRequest(async () => {
    await startSession(manager.id);
    assert.deepEqual(await changeAssignment(shift(1, 31, "NIGHT")), { ok: true });
    const nightDate = jalaliDayToDatabaseDate(year, 1, 31);
    const restDate = jalaliDayToDatabaseDate(year, 2, 1);
    let night = await db.shiftAssignment.findUniqueOrThrow({
      where: { nurseId_date: { nurseId: active.id, date: nightDate } },
    });
    const rest = await db.shiftAssignment.findUniqueOrThrow({
      where: { nurseId_date: { nurseId: active.id, date: restDate } },
    });
    assert.deepEqual([rest.shiftType, rest.nightRestForId, rest.isGeneratedNightRest], ["OFF", night.id, true]);
    const displayed = await readMonthlyRoster(year, 2);
    assert.equal(displayed.find(({ id }) => id === active.id)?.shifts[restDate.toISOString().slice(0, 10)]?.isNightRestDay, true);

    const updateRest = { ...shift(2, 1, "DAY"), kind: "update", id: rest.id, revision: rest.revision };
    const deleteRest = { kind: "delete", id: rest.id, revision: rest.revision };
    const replaceRest = { ...shift(2, 1, "DAY"), kind: "replace", id: rest.id, revision: rest.revision };
    const locked = { ok: false, message: lockedNightRestMessage };
    assert.deepEqual(await changeAssignment(updateRest), locked);
    assert.deepEqual(await changeAssignment(deleteRest), locked);
    assert.deepEqual(await changeStaffAssignment(replaceRest), locked);

    assert.deepEqual(await changeAssignment({
      ...shift(1, 31, "DAY"), kind: "update", id: night.id, revision: night.revision,
    }), { ok: true });
    assert.equal(await db.shiftAssignment.findUnique({ where: { id: rest.id } }), null);

    night = await db.shiftAssignment.findUniqueOrThrow({ where: { id: night.id } });
    assert.deepEqual(await changeAssignment({
      ...shift(1, 31, "NIGHT"), kind: "update", id: night.id, revision: night.revision,
    }), { ok: true });
    night = await db.shiftAssignment.findUniqueOrThrow({ where: { id: night.id } });
    assert.deepEqual(await changeAssignment({
      ...shift(2, 3, "NIGHT"), kind: "update", id: night.id, revision: night.revision,
    }), { ok: true });
    assert.equal(await db.shiftAssignment.findUnique({ where: { nurseId_date: { nurseId: active.id, date: restDate } } }), null);
    const movedRestDate = jalaliDayToDatabaseDate(year, 2, 4);
    const movedRest = await db.shiftAssignment.findUniqueOrThrow({
      where: { nurseId_date: { nurseId: active.id, date: movedRestDate } },
    });
    assert.deepEqual([movedRest.shiftType, movedRest.nightRestForId], ["OFF", night.id]);

    night = await db.shiftAssignment.findUniqueOrThrow({ where: { id: night.id } });
    assert.deepEqual(await changeAssignment({ kind: "delete", id: night.id, revision: night.revision }), { ok: true });
    assert.equal(await db.shiftAssignment.findUnique({ where: { id: movedRest.id } }), null);

    assert.deepEqual(await changeAssignment(shift(2, 11, "OFF")), { ok: true });
    const manualRestDate = jalaliDayToDatabaseDate(year, 2, 11);
    const manualRest = await db.shiftAssignment.findUniqueOrThrow({
      where: { nurseId_date: { nurseId: active.id, date: manualRestDate } },
    });
    assert.deepEqual(await changeAssignment(shift(2, 10, "NIGHT")), { ok: true });
    const adoptedRest = await db.shiftAssignment.findUniqueOrThrow({ where: { id: manualRest.id } });
    assert.deepEqual([adoptedRest.nightRestForId !== null, adoptedRest.isGeneratedNightRest], [true, false]);
    assert.deepEqual(await changeAssignment({
      ...shift(2, 11, "LEAVE"), kind: "update", id: manualRest.id, revision: manualRest.revision,
    }), locked);
    const adoptedNight = await db.shiftAssignment.findUniqueOrThrow({
      where: { nurseId_date: { nurseId: active.id, date: jalaliDayToDatabaseDate(year, 2, 10) } },
    });
    assert.deepEqual(await changeAssignment({
      kind: "delete", id: adoptedNight.id, revision: adoptedNight.revision,
    }), { ok: true });
    const releasedRest = await db.shiftAssignment.findUniqueOrThrow({ where: { id: manualRest.id } });
    assert.deepEqual([releasedRest.shiftType, releasedRest.nightRestForId, releasedRest.isGeneratedNightRest], ["OFF", null, false]);
    assert.deepEqual(await changeAssignment({
      ...shift(2, 11, "LEAVE"), kind: "update", id: releasedRest.id, revision: releasedRest.revision,
    }), { ok: true });

    assert.deepEqual(await changeAssignment(shift(2, 21, "LEAVE")), { ok: true });
    const blockedNight = await changeAssignment(shift(2, 20, "NIGHT"));
    assert.ok(!blockedNight.ok && blockedNight.message.includes("روز بعد"));
    const unchangedLeave = await db.shiftAssignment.findUnique({
      where: { nurseId_date: { nurseId: active.id, date: jalaliDayToDatabaseDate(year, 2, 21) } },
    });
    const noNight = await db.shiftAssignment.findUnique({
      where: { nurseId_date: { nurseId: active.id, date: jalaliDayToDatabaseDate(year, 2, 20) } },
    });
    assert.equal(unchangedLeave?.shiftType, "LEAVE");
    assert.equal(noNight, null);
  });
});

test("NIGHT spacing and auto-OFF cross Jalali month and Nowruz boundaries", async (t) => {
  const { year, manager, active } = await fixture(t, 1516, 1517);
  const shift = (periodYear: number, month: number, day: number, type: ShiftType) =>
    createShift(active.id, periodYear, month, day, type);
  await withRequest(async () => {
    await startSession(manager.id);
    assert.deepEqual(await changeAssignment(shift(year, 1, 31, "NIGHT")), { ok: true });
    const firstOfMonth = jalaliDayToDatabaseDate(year, 2, 1);
    const autoOff = await db.shiftAssignment.findUniqueOrThrow({
      where: { nurseId_date: { nurseId: active.id, date: firstOfMonth } },
    });
    assert.equal(autoOff.shiftType, "OFF");
    assert.deepEqual(await changeAssignment(shift(year, 2, 1, "NIGHT")), nightInterval);
    assert.deepEqual(await changeAssignment(shift(year, 2, 2, "NIGHT")), nightInterval);
    assert.deepEqual(await changeAssignment(shift(year, 2, 3, "NIGHT")), { ok: true });
    assert.deepEqual(await changeAssignment(shift(year, 2, 4, "DAY")), {
      ok: false, message: lockedNightRestMessage,
    });
    assert.deepEqual(await changeAssignment(shift(year, 2, 6, "NIGHT")), { ok: true });
    assert.deepEqual(await changeAssignment(shift(year, 2, 8, "DAY")), { ok: true });

    const lastDay = monthCalendar(year, 12).days.length;
    assert.deepEqual(await changeAssignment(shift(year, 12, lastDay, "NIGHT")), { ok: true });
    const nowruzRestDate = jalaliDayToDatabaseDate(year + 1, 1, 1);
    const nowruzRest = await db.shiftAssignment.findUniqueOrThrow({
      where: { nurseId_date: { nurseId: active.id, date: nowruzRestDate } },
    });
    assert.deepEqual([nowruzRest.shiftType, nowruzRest.isGeneratedNightRest], ["OFF", true]);
    assert.deepEqual(await changeAssignment(shift(year, 12, lastDay - 2, "NIGHT")), nightInterval);
    assert.deepEqual(await changeAssignment(shift(year, 12, lastDay - 3, "NIGHT")), { ok: true });
  });
});

test("concurrent next-day assignments cannot bypass automatic NIGHT rest", async (t) => {
  const { year, manager, active } = await fixture(t, 1518);
  await withRequest(async () => {
    await startSession(manager.id);
    const outcomes = await Promise.all([
      changeAssignment(createShift(active.id, year, 1, 10, "NIGHT")),
      changeAssignment(createShift(active.id, year, 1, 11, "DAY")),
    ]);
    assert.equal(outcomes.filter(({ ok }) => ok).length, 1);
    const night = await db.shiftAssignment.findUnique({
      where: { nurseId_date: { nurseId: active.id, date: jalaliDayToDatabaseDate(year, 1, 10) } },
    });
    const following = await db.shiftAssignment.findUnique({
      where: { nurseId_date: { nurseId: active.id, date: jalaliDayToDatabaseDate(year, 1, 11) } },
    });
    if (night) {
      assert.equal(night.shiftType, "NIGHT");
      assert.equal(following?.shiftType, "OFF");
      assert.equal(following?.nightRestForId, night.id);
    } else {
      assert.equal(following?.shiftType, "DAY");
    }
  });
});

test("two editors competing for the last working shift can commit only one assignment", async (t) => {
  const { year, manager, active } = await fixture(t, 1508);
  await seed23WorkingShifts(active.id, year);
  await withRequest(async () => {
    await startSession(manager.id);
    const days = [25, 26];
    const results = await Promise.all(days.map((day) => changeAssignment(createShift(active.id, year, 1, day, "DAY"))));
    assert.equal(results.filter((result) => result.ok).length, 1);
    assert.deepEqual(results.filter((result) => !result.ok), [monthlyLimit]);
    const rejectedDay = days[results.findIndex((result) => !result.ok)];
    assert.equal(await db.shiftAssignment.count({ where: { nurseId: active.id } }), 24);
    assert.equal(await db.shiftAssignment.count({ where: {
      nurseId: active.id, date: jalaliDayToDatabaseDate(year, 1, rejectedDay),
    } }), 0);
  });
});

test("simultaneous opposite transfers lock both nurses and retain revision checks", async (t) => {
  const { year, manager, active, inactive } = await fixture(t, 1509);
  const other = await db.nurse.update({ where: { id: inactive.id }, data: { isActive: true } });
  await withRequest(async () => {
    await startSession(manager.id);
    const first = createShift(active.id, year, 1, 1, "NIGHT");
    const second = createShift(other.id, year, 1, 8, "NIGHT");
    assert.deepEqual(await changeAssignment(first), { ok: true });
    assert.deepEqual(await changeAssignment(second), { ok: true });
    const rows = await db.shiftAssignment.findMany({
      where: { schedule: { year }, shiftType: "NIGHT" }, orderBy: { date: "asc" },
    });
    const toOther = { ...first, kind: "update", nurseId: other.id, id: rows[0].id, revision: 0 };
    const toActive = { ...second, kind: "update", nurseId: active.id, id: rows[1].id, revision: 0 };
    assert.deepEqual(await Promise.all([changeAssignment(toOther), changeAssignment(toActive)]), [{ ok: true }, { ok: true }]);
    assert.equal((await changeAssignment(toOther)).ok, false);
    assert.deepEqual(await db.shiftAssignment.findMany({
      where: { schedule: { year }, shiftType: "NIGHT" },
      orderBy: { date: "asc" }, select: { id: true, nurseId: true, revision: true },
    }), [
      { id: rows[0].id, nurseId: other.id, revision: 1 },
      { id: rows[1].id, nurseId: active.id, revision: 1 },
    ]);
  });
});

async function requestAccounts(t: TestContext) {
  const prefix = `requests-${randomUUID()}`;
  const owned = { username: { startsWith: prefix } };
  t.after(async () => {
    await db.$transaction([
      db.notification.deleteMany({ where: { OR: [{ recipient: owned }, { request: { requester: owned } }] } }),
      db.request.deleteMany({ where: { requester: owned } }),
      db.user.deleteMany({ where: owned }),
    ]);
  });
  const password = "integration-staff-account";
  const passwordHash = await hashPassword(password);
  const [staff, otherStaff, manager, otherManager, admin] = await Promise.all(
    (["NURSE", "NURSE", "HEAD_NURSE", "HEAD_NURSE", "ADMIN"] as const).map((role, index) => db.user.create({
      data: { username: `${prefix}-${index}`, fullName: `Test account ${index}`, role, passwordHash },
    })),
  );
  return { staff, otherStaff, manager, otherManager, admin, password };
}

function asUser<T>(id: string, run: () => Promise<T>) {
  return withRequest(async () => {
    await startSession(id);
    return run();
  });
}

function redirectTo(path: string) {
  return (error: unknown) => error instanceof Error && error.message === "NEXT_REDIRECT" &&
    "digest" in error && typeof error.digest === "string" && error.digest.split(";")[2] === path;
}

test("staff sign-in creates a session and preserves schedule authorization", async (t) => {
  const { staff, manager, admin, password } = await requestAccounts(t);
  const form = new FormData();
  form.set("username", staff.username);
  form.set("password", "incorrect-password");
  await withRequest(async ({ cookies }) => {
    assert.equal(await signIn("", form), "نام کاربری یا گذرواژه درست نیست.");
    assert.equal(cookies.size, 0);
    form.set("password", password);
    await assert.rejects(signIn("", form), redirectTo("/"));
    assert.equal((await listRequests({})).user.id, staff.id);
    await assert.rejects(readMonthlyRoster(1405, 9), redirectTo("/sign-in"));
    assert.deepEqual(await changeAssignment({}), {
      ok: false, message: "برای مدیریت شیفت‌ها باید با حساب مجاز وارد شوید.",
    });
  });
  for (const user of [manager, admin]) {
    await withRequest(async () => {
      form.set("username", user.username);
      await assert.rejects(signIn("", form), redirectTo("/"));
    });
  }
  await withRequest(async () => {
    form.set("username", staff.username);
    form.set("year", "1405");
    form.set("month", "9");
    await assert.rejects(signIn("", form), redirectTo("/?year=1405&month=9"));
  });
  await withRequest(async () => {
    form.set("username", manager.username);
    form.set("year", "1405");
    form.set("month", "9");
    await assert.rejects(signIn("", form), redirectTo("/?year=1405&month=9"));
  });
});

test("request submission uses session identity and staff sees only their own history", async (t) => {
  const { staff, otherStaff, manager, admin } = await requestAccounts(t);
  const payload = { category: "LEAVE", body: "  درخواست آزمایشی  " };
  await withRequest(async () => {
    await assert.rejects(listRequests({}), redirectTo("/sign-in"));
    assert.equal((await submitRequest(payload)).ok, false);
  });
  await asUser(admin.id, async () => {
    await assert.rejects(listRequests({}), redirectTo("/"));
    assert.equal((await submitRequest(payload)).ok, false);
  });
  assert.equal((await asUser(manager.id, () => submitRequest(payload))).ok, false);

  const own = await asUser(staff.id, async () => {
    assert.equal((await submitRequest({ ...payload, body: "   " })).ok, false);
    assert.equal((await submitRequest({ ...payload, category: "INVALID" })).ok, false);
    assert.equal(await db.request.count({ where: { requesterId: staff.id } }), 0);
    for (const category of Object.values(RequestCategory)) {
      const result = await submitRequest({ ...payload, category, requesterId: otherStaff.id, requesterRole: "HEAD_NURSE" });
      assert.equal(result.ok, true);
    }
    return (await listRequests({ category: "LEAVE", status: "REJECTED" })).requests;
  });
  assert.equal(own.length, 4);
  assert.ok(own.every((request) => request.requesterName === staff.fullName && request.requesterRole === "NURSE" &&
    request.status === "PENDING" && request.body === payload.body.trim()));
  assert.equal(await db.request.count({ where: { requesterId: staff.id } }), 4);
  assert.deepEqual((await asUser(otherStaff.id, () => listRequests({}))).requests, []);
  assert.equal((await asUser(otherStaff.id, () => submitRequest(payload))).ok, true);

  const visible = (await asUser(manager.id, () => listRequests({ category: "LEAVE", status: "PENDING" }))).requests;
  assert.ok(visible.every((request) => request.category === "LEAVE" && request.status === "PENDING"));
  for (const user of [staff, otherStaff]) assert.ok(visible.some((request) => request.requesterName === user.fullName &&
    own.some((entry) => entry.id === request.id) === (user.id === staff.id)));

  const managers = await db.user.findMany({ where: { role: "HEAD_NURSE" }, select: { id: true }, orderBy: { id: "asc" } });
  for (const request of own) {
    const notices = await db.notification.findMany({ where: { requestId: request.id }, select: { recipientId: true },
      orderBy: { recipientId: "asc" } });
    assert.deepEqual(notices.map((notice) => notice.recipientId), managers.map((user) => user.id));
  }
});

test("request reviews notify the requester once, even when two Head Nurses decide concurrently", async (t) => {
  const { staff, otherStaff, manager, otherManager, admin } = await requestAccounts(t);
  const [approval, rejection, contested] = await Promise.all(["Approve", "Reject", "Concurrent"].map((body) =>
    db.request.create({ data: { requesterId: staff.id, requesterName: staff.fullName, requesterRole: staff.role,
      category: "SHIFT_SWAP", body } })));
  const approve = { id: approval.id, decision: "APPROVED" };
  const reject = { id: rejection.id, decision: "REJECTED" };
  assert.equal((await withRequest(() => reviewRequest(approve))).ok, false);
  for (const user of [staff, otherStaff, admin]) {
    assert.equal((await asUser(user.id, () => reviewRequest(approve))).ok, false);
  }
  assert.equal((await db.request.findUniqueOrThrow({ where: { id: approval.id } })).status, "PENDING");
  assert.equal(await db.notification.count({ where: { requestId: approval.id } }), 0);

  assert.equal((await asUser(manager.id, () => reviewRequest(approve))).ok, true);
  assert.equal((await asUser(manager.id, () => reviewRequest(reject))).ok, true);
  assert.equal((await asUser(otherManager.id, () => reviewRequest({ ...approve, decision: "REJECTED" }))).ok, false);
  const outcomes = await Promise.all([
    asUser(manager.id, () => reviewRequest({ ...approve, id: contested.id })),
    asUser(otherManager.id, () => reviewRequest({ ...reject, id: contested.id })),
  ]);
  assert.equal(outcomes.filter((outcome) => outcome.ok).length, 1);
  const expected = [
    { request: approval, reviewerId: manager.id, status: "APPROVED" },
    { request: rejection, reviewerId: manager.id, status: "REJECTED" },
    { request: contested, reviewerId: outcomes[0].ok ? manager.id : otherManager.id,
      status: outcomes[0].ok ? "APPROVED" : "REJECTED" },
  ];
  for (const { request, reviewerId, status } of expected) {
    const saved = await db.request.findUniqueOrThrow({ where: { id: request.id } });
    assert.deepEqual([saved.status, saved.reviewerId], [status, reviewerId]);
    assert.ok(saved.decidedAt);
    const notices = await db.notification.findMany({ where: { requestId: request.id } });
    assert.deepEqual(notices.map((notice) => notice.recipientId), [staff.id]);
    assert.match(notices[0].summary, status === "APPROVED" ? /تأیید شد/ : /رد شد/);
  }
});

test("notification queries show only the recipient's messages and ten newest unread summaries", async (t) => {
  const { staff, manager, admin } = await requestAccounts(t);
  const date = (minute: number) => new Date(Date.UTC(2026, 11, 2, 8, minute));
  const unread = await db.notification.createManyAndReturn({ data: Array.from({ length: 12 }, (_, minute) => ({
    recipientId: staff.id, summary: `unread ${minute}`, body: "full text", createdAt: date(minute),
  })) });
  const [read, deleted, deletedUnread, managerMessage, adminMessage] = await Promise.all([
      { recipientId: staff.id, summary: "read", body: "read body", createdAt: date(12), readAt: date(13) },
      { recipientId: staff.id, summary: "deleted after reading", body: "deleted body", createdAt: date(14),
        readAt: date(15), deletedAt: date(16) },
      { recipientId: staff.id, summary: "deleted before reading", body: "deleted body", createdAt: date(17), deletedAt: date(18) },
      { recipientId: manager.id, summary: "manager's message", body: "private manager body", createdAt: date(19) },
      { recipientId: admin.id, summary: "admin's message", body: "private admin body", createdAt: date(20) },
  ].map((data) => db.notification.create({ data })));
  const newest = unread.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).map(({ id }) => id);
  await withRequest(async () => {
    assert.deepEqual(await notificationPreview(), { unreadCount: 0, messages: [] });
    await assert.rejects(listMessages("unread"), redirectTo("/sign-in"));
    assert.equal((await openMessage(managerMessage.id)).ok, false);
    assert.equal((await changeMessage({ id: managerMessage.id, action: "read" })).ok, false);
  });
  await asUser(staff.id, async () => {
    const preview = await notificationPreview();
    assert.equal(preview.unreadCount, 12);
    assert.deepEqual(preview.messages.map(({ id }) => id), newest.slice(0, 10));
    assert.ok(preview.messages.every((message) => !("body" in message)));
    assert.deepEqual((await listMessages("unread")).messages.map(({ id }) => id), newest);
    assert.deepEqual((await listMessages("read")).messages.map(({ id }) => id), [read.id]);
    assert.deepEqual((await listMessages("deleted")).messages.map(({ id }) => id), [deletedUnread.id, deleted.id]);
    assert.deepEqual(await openMessage(managerMessage.id), await openMessage(randomUUID()));
    for (const action of ["read", "delete", "restore"]) {
      assert.equal((await changeMessage({ id: managerMessage.id, action, recipientId: manager.id })).ok, false);
    }
  });
  for (const [user, message] of [[manager, managerMessage], [admin, adminMessage]] as const) {
    await asUser(user.id, async () => {
      assert.deepEqual((await notificationPreview()).messages.map(({ id }) => id), [message.id]);
      assert.equal((await openMessage(message.id)).ok, true);
      assert.equal((await openMessage(newest[0])).ok, false);
      assert.equal((await changeMessage({ id: newest[0], action: "delete" })).ok, false);
    });
  }
  assert.deepEqual(await db.notification.findUnique({ where: { id: managerMessage.id } }), managerMessage);
});

test("notification details preserve unread state and explicit actions move messages between tabs", async (t) => {
  const { staff } = await requestAccounts(t);
  const message = await db.notification.create({ data: {
    recipientId: staff.id, summary: "notification", body: "full notification content",
  } });
  await withRequest(async ({ invalidatedPaths }) => {
    await startSession(staff.id);
    const opened = await openMessage(message.id);
    assert.ok(opened.ok && opened.message.body === message.body && opened.message.unread);
    assert.deepEqual(await db.notification.findUnique({ where: { id: message.id } }), message);
    assert.deepEqual(invalidatedPaths, []);

    const read = { id: message.id, action: "read" };
    const attempts = await Promise.all([changeMessage(read), changeMessage(read)]);
    assert.equal(attempts.filter((result) => result.ok).length, 1);
    assert.deepEqual(invalidatedPaths.slice(0, 3), ["/", "/requests", "/messages"]);
    assert.equal((await notificationPreview()).unreadCount, 0);
    assert.deepEqual((await listMessages("read")).messages.map(({ id }) => id), [message.id]);
    const savedRead = await db.notification.findUniqueOrThrow({ where: { id: message.id } });
    assert.ok(savedRead.readAt);

    assert.deepEqual(await changeMessage({ id: message.id, action: "delete" }), { ok: true });
    const removed = await db.notification.findUniqueOrThrow({ where: { id: message.id } });
    assert.deepEqual(removed.readAt, savedRead.readAt);
    assert.ok(removed.deletedAt);
    assert.deepEqual((await listMessages("read")).messages, []);
    assert.deepEqual((await listMessages("deleted")).messages.map(({ id }) => id), [message.id]);
    assert.equal((await changeMessage(read)).ok, false);

    assert.deepEqual(await changeMessage({ id: message.id, action: "restore" }), { ok: true });
    assert.deepEqual(await db.notification.findUnique({ where: { id: message.id } }), message);
    assert.deepEqual((await listMessages("deleted")).messages, []);
    const restored = await notificationPreview();
    assert.equal(restored.unreadCount, 1);
    assert.deepEqual(restored.messages.map(({ id }) => id), [message.id]);
  });
});

test("staff directory requires a current Head Nurse session", async (t) => {
  const { staff, manager, admin } = await requestAccounts(t);
  await withRequest(() => assert.rejects(listStaff(), redirectTo("/sign-in")));
  await asUser(staff.id, () => assert.rejects(listStaff(), redirectTo("/")));
  await asUser(admin.id, () => assert.rejects(listStaff(), redirectTo("/")));
  await asUser(manager.id, async () => {
    const directory = await listStaff();
    assert.equal(directory.user.id, manager.id);
    assert.deepEqual(directory.month, currentJalaliMonth());
    for (const account of [staff, manager, admin]) {
      const person = directory.people.find(({ id }) => id === account.id);
      assert.ok(person);
      assert.equal(person.workingShifts, 0);
      assert.ok(!("passwordHash" in person) && !("nationalId" in person));
    }
  });
});

test("staff directory counts only working assignments in the selected month and refreshes after writes", async (t) => {
  const { year, manager, active, inactive, create } = await fixture(t, 1510);
  const month = { year, month: 1 };
  const followingMonth = { year, month: 2 };
  const [current, following] = await Promise.all([
    db.shiftSchedule.create({ data: month }),
    db.shiftSchedule.create({ data: followingMonth }),
  ]);
  const types = ["DAY", "EVENING", "NIGHT"] as const;
  await db.shiftAssignment.createMany({
    data: [active, inactive].flatMap((nurse, index) => [
      ...Array.from({ length: maxMonthlyWorkingShifts + index }, (_, day) => ({
        nurseId: nurse.id, scheduleId: current.id, date: jalaliDayToDatabaseDate(year, 1, day + 1),
        shiftType: types[day % types.length],
      })),
      ...(["OFF", "LEAVE"] as const).map((shiftType, offset) => ({
        nurseId: nurse.id, scheduleId: current.id, date: jalaliDayToDatabaseDate(year, 1, maxMonthlyWorkingShifts + 2 + offset), shiftType,
      })),
      { nurseId: nurse.id, scheduleId: following.id, date: jalaliDayToDatabaseDate(year, 2, 1), shiftType: "DAY" as const },
    ]),
  });
  await withRequest(async ({ invalidatedPaths }) => {
    await startSession(manager.id);
    const at = async (period: { year: number; month: number }) => (await listStaff(period)).people
      .filter(({ id }) => id === active.userId || id === inactive.userId)
      .map(({ id, workingShifts }) => [id, workingShifts] as const);
    assert.deepEqual(new Map(await at(month)), new Map([
      [active.userId, maxMonthlyWorkingShifts], [inactive.userId, maxMonthlyWorkingShifts + 1],
    ]));
    assert.deepEqual(new Map(await at(followingMonth)), new Map([[active.userId, 1], [inactive.userId, 1]]));
    assert.deepEqual(await changeAssignment({ ...create, date: { ...create.date, month: "2", day: "2" }, shiftType: "DAY" }), { ok: true });
    assert.deepEqual(new Map(await at(followingMonth)), new Map([[active.userId, 2], [inactive.userId, 1]]));
    assert.deepEqual(invalidatedPaths, ["/", "/staff"]);
  });
});

test("staff shift assignment creates and replaces in place using the observed revision", async (t) => {
  const { year, manager, active, create } = await fixture(t, 1511);
  const period = { year, month: 1 };
  await withRequest(async ({ invalidatedPaths }) => {
    await startSession(manager.id);
    const row = (await listStaff(period)).people.find(({ id }) => id === active.userId);
    assert.deepEqual(row?.nurse, { id: active.id, employeeNumber: active.employeeNumber, isActive: true });
    assert.deepEqual(await readStaffAssignment(create), { ok: true, shift: null });
    assert.equal(await db.shiftSchedule.count({ where: period }), 0);
    assert.deepEqual(await changeStaffAssignment(create), { ok: true });

    const inspected = await readStaffAssignment(create);
    assert.ok(inspected.ok && inspected.shift);
    const original = inspected.shift;
    const replacement = { ...create, kind: "replace", id: original.id, revision: original.revision, shiftType: "DAY" };
    const duplicate = await changeStaffAssignment({ ...create, shiftType: "EVENING" });
    assert.ok(!duplicate.ok && duplicate.message.includes("شیفتی ثبت شده است"));
    const wrongDate = await changeStaffAssignment({ ...replacement, date: { ...create.date, day: "2" } });
    assert.ok(!wrongDate.ok && wrongDate.message.includes("شیفت تغییر کرده یا حذف شده است"));
    const wrongNurse = await changeStaffAssignment({ ...replacement, nurseId: manager.id });
    assert.ok(!wrongNurse.ok);
    assert.deepEqual(await readStaffAssignment(create), inspected);

    invalidatedPaths.length = 0;
    assert.deepEqual(await changeStaffAssignment(replacement), { ok: true });
    assert.deepEqual(invalidatedPaths, ["/", "/staff"]);
    const stale = await changeStaffAssignment({ ...replacement, shiftType: "NIGHT" });
    assert.ok(!stale.ok && stale.message.includes("شیفت تغییر کرده یا حذف شده است"));
    assert.deepEqual(await readStaffAssignment(create), {
      ok: true, shift: { id: original.id, revision: original.revision + 1, shiftType: "DAY", isNightRestDay: false },
    });
    const makeNight = {
      ...create,
      kind: "replace",
      id: original.id,
      revision: original.revision + 1,
      shiftType: "NIGHT",
    };
    assert.deepEqual(await changeStaffAssignment(makeNight), { ok: true });
    const followingDate = jalaliDayToDatabaseDate(year, 1, 2);
    const followingRest = await db.shiftAssignment.findUniqueOrThrow({
      where: { nurseId_date: { nurseId: active.id, date: followingDate } },
    });
    assert.deepEqual([followingRest.shiftType, followingRest.isGeneratedNightRest], ["OFF", true]);
    const lockedStaffRest = await changeStaffAssignment({
      ...create,
      date: { ...create.date, day: "2" },
      kind: "replace",
      id: followingRest.id,
      revision: followingRest.revision,
      shiftType: "DAY",
    });
    assert.ok(!lockedStaffRest.ok && lockedStaffRest.message.includes("قابل تغییر یا حذف نیست"));
    assert.equal((await listStaff(period)).people.find(({ id }) => id === active.userId)?.workingShifts, 1);
    assert.equal(await db.shiftAssignment.count({ where: { nurseId: active.id } }), 2);
  });
});

test("staff shift assignment rejects unauthorized sessions and inactive or missing nurses", async (t) => {
  const { manager, active, inactive, create } = await fixture(t, 1512);
  async function assertDenied() {
    const read = await readStaffAssignment(create);
    const write = await changeStaffAssignment(create);
    assert.ok(!read.ok && read.message.includes("فقط برای سرپرستار"));
    assert.deepEqual(write, read);
  }
  await withRequest(assertDenied);
  await asUser(active.userId, assertDenied);
  await asUser(manager.id, async () => {
    await db.user.update({ where: { id: manager.id }, data: { role: "ADMIN" } });
    await assertDenied();
    await db.user.update({ where: { id: manager.id }, data: { role: "HEAD_NURSE" } });

    for (const nurseId of [inactive.id, manager.id]) {
      const command = { ...create, nurseId };
      const read = await readStaffAssignment(command);
      assert.ok(!read.ok && read.message.includes("پرستار فعال"));
      assert.deepEqual(await changeStaffAssignment(command), read);
    }
    assert.deepEqual(await changeStaffAssignment(create), { ok: true });
    const inspected = await readStaffAssignment(create);
    assert.ok(inspected.ok && inspected.shift);
    await db.nurse.update({ where: { id: active.id }, data: { isActive: false } });
    const { id, revision } = inspected.shift;
    const replacement = await changeStaffAssignment({ ...create, kind: "replace", id, revision, shiftType: "DAY" });
    assert.ok(!replacement.ok && replacement.message.includes("پرستار فعال"));
    const saved = await db.shiftAssignment.findUniqueOrThrow({ where: { id } });
    assert.equal(saved.revision, revision);
    assert.equal(saved.shiftType, "OFF");
  });
});

async function personnelFixture(t: TestContext) {
  const accounts = await requestAccounts(t);
  const prefix = `new-personnel-${randomUUID()}`;
  t.after(async () => {
    const owned = { username: { startsWith: prefix } };
    await db.$transaction([
      db.nurse.deleteMany({ where: { user: owned } }),
      db.user.deleteMany({ where: owned }),
    ]);
  });
  const password = "Valid-staff-password1!";
  const form = (fields: Record<string, string> = {}, photo?: File) => {
    const data = new FormData();
    const defaults = {
      username: `${prefix}-staff`, employeeNumber: prefix, firstName: "مریم", lastName: "آزمایشی",
      jobTitle: "پرستار رسمی", nationalId: "۰۰١۲۳۴۵۶۷۹", phoneNumber: "+۹۸ ۹۱۲ ۱۲۳ ۴۵۶۷",
      birthYear: "۱۴۰۳", birthMonth: "۱۲", birthDay: "۳۰", monthlyWorkingHours: "۱۷۶٫۵",
      newPassword: password, confirmation: password,
    };
    for (const [key, value] of Object.entries({ ...defaults, ...fields })) data.set(key, value);
    if (photo) data.set("photo", photo);
    return data;
  };
  return { ...accounts, prefix, password, form };
}

test("personnel creation requires Head Nurse authorization and validates submitted fields", async (t) => {
  const { manager, staff, admin, prefix, form } = await personnelFixture(t);
  assert.match((await withRequest(() => createPersonnel(form()))).error, /فقط برای سرپرستار/);
  for (const user of [staff, admin]) {
    assert.match((await asUser(user.id, () => createPersonnel(form()))).error, /فقط برای سرپرستار/);
  }
  await asUser(manager.id, async () => {
    for (const [fields, expected] of [
      [{ firstName: "  " }, /نام را وارد کنید/],
      [{ jobTitle: "" }, /سمت را از فهرست انتخاب کنید/],
      [{ jobTitle: "پرستار بخش" }, /سمت را از فهرست انتخاب کنید/],
      [{ newPassword: "weak", confirmation: "weak" }, /شرایط فهرست/],
      [{ confirmation: "different" }, /مطابقت ندارد/],
      [{ birthMonth: "۱۳" }, /تاریخ تولد/],
      [{ birthYear: "۱۴۰۴", birthMonth: "۱۲", birthDay: "۳۰" }, /تاریخ تولد/],
      [{ birthYear: String(tehranJalaliDate().jy + 1), birthMonth: "1", birthDay: "1" }, /تاریخ تولد/],
      [{ phoneNumber: "123" }, /شماره تماس/],
      [{ nationalId: "123" }, /کد ملی باید ۱۰ رقم باشد/],
      [{ nationalId: "00123456790" }, /کد ملی باید ۱۰ رقم باشد/],
      [{ nationalId: "001234567a" }, /کد ملی باید ۱۰ رقم باشد/],
      [{ nationalId: "0012345678" }, /رقم کنترل کد ملی معتبر نیست/],
      [{ nationalId: "۰۰۰۰۰۰۰۰۰۰" }, /۱۰ رقم یکسان/],
      [{ nationalId: "١١١١١١١١١١" }, /۱۰ رقم یکسان/],
      [{ yearsOfExperience: "-1" }, /سابقهٔ کار/],
      [{ monthlyWorkingHours: "176.555" }, /ساعات موظفی/],
      [{ photo: "not a file" }, /فایل عکس/],
    ] as const) {
      assert.match((await createPersonnel(form(fields))).error, expected);
    }
  });
  assert.equal(await db.user.count({ where: { username: { startsWith: prefix } } }), 0);
});

test("personnel creation hashes the password, fixes the role and rolls back duplicate identifiers", async (t) => {
  const { manager, admin, prefix, password, form } = await personnelFixture(t);
  const username = `${prefix}-staff`;
  await withRequest(async ({ cookies, invalidatedPaths }) => {
    await startSession(manager.id);
    const cookie = cookies.get("shift_session");
    await assert.rejects(createPersonnel(form({ role: "ADMIN", id: admin.id, profileImageUrl: "https://example.invalid/photo" })),
      redirectTo("/staff?created=1"));
    assert.deepEqual(invalidatedPaths, ["/staff", "/"]);
    assert.deepEqual(cookies.get("shift_session"), cookie);
  });

  const saved = await db.user.findUniqueOrThrow({ where: { username }, include: { nurse: true } });
  assert.equal(saved.role, "NURSE");
  assert.notEqual(saved.id, admin.id);
  assert.equal(saved.profileImageUrl, null);
  assert.deepEqual(
    [saved.fullName, saved.jobTitle, saved.nationalId, saved.phoneNumber, saved.monthlyWorkingHours?.toString()],
    ["مریم آزمایشی", "پرستار رسمی", "0012345679", "09121234567", "176.5"],
  );
  assert.equal(saved.dateOfBirth?.toISOString(), jalaliDayToDatabaseDate(1403, 12, 30).toISOString());
  assert.equal(saved.nurse?.employeeNumber, prefix);
  assert.equal(saved.nurse?.isActive, true);
  assert.notEqual(saved.passwordHash, password);
  assert.ok(await verifyPassword(password, saved.passwordHash));
  assert.equal(await db.session.count({ where: { userId: saved.id } }), 0);

  await asUser(manager.id, async () => {
    assert.match((await createPersonnel(form({ employeeNumber: `${prefix}-other` }))).error, /قبلاً ثبت شده/);
    assert.match((await createPersonnel(form({ username: `${prefix}-other` }))).error, /قبلاً ثبت شده/);
  });
  assert.equal(await db.user.count({ where: { username: { startsWith: prefix } } }), 1);
  assert.equal(await db.nurse.count({ where: { employeeNumber: { startsWith: prefix } } }), 1);
});

test("personnel creation validates image bytes and serves persistent photos only to the owner or a Head Nurse", async (t) => {
  const { manager, staff, admin, prefix, form } = await personnelFixture(t);
  const png = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#00635c" } }).png().toBuffer();
  const file = (bytes: Uint8Array, type: string) => new File([new Uint8Array(bytes)], "photo", { type });
  await asUser(manager.id, async () => {
    assert.match((await createPersonnel(form({}, file(new Uint8Array(maxPhotoBytes + 1), "image/png")))).error, /حجم عکس/);
    assert.match((await createPersonnel(form({}, file(png, "image/svg+xml")))).error, /JPEG/);
    assert.match((await createPersonnel(form({}, file(png, "image/jpeg")))).error, /عکس معتبر نیست/);
    assert.match((await createPersonnel(form({}, file(png.subarray(0, 32), "image/png")))).error, /عکس معتبر نیست/);
    assert.equal(await db.user.count({ where: { username: { startsWith: prefix } } }), 0);
    await assert.rejects(createPersonnel(form({}, file(png, "image/png"))), redirectTo("/staff?created=1"));
    assert.match((await createPersonnel(form({ username: `${prefix}-other` }, file(png, "image/png")))).error, /قبلاً ثبت شده/);
  });
  const saved = await db.user.findUniqueOrThrow({ where: { username: `${prefix}-staff` }, include: { personnelPhoto: true } });
  assert.equal(saved.profileImageUrl, `/personal-information/photo/${saved.id}`);
  assert.ok(saved.personnelPhoto);
  assert.equal(await db.user.count({ where: { username: { startsWith: prefix } } }), 1);
  const get = () => getPersonnelPhoto(new Request("http://localhost" + saved.profileImageUrl), {
    params: Promise.resolve({ userId: saved.id }),
  });
  assert.equal((await withRequest(get)).status, 404);
  for (const user of [staff, admin]) assert.equal((await asUser(user.id, get)).status, 404);
  for (const user of [manager, saved]) {
    const response = await asUser(user.id, get);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal(response.headers.get("content-type"), "image/webp");
    const image = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    assert.deepEqual([image.format, image.width, image.height], ["webp", 512, 384]);
  }
});

test("personnel editing requires a Head Nurse and handles missing and legacy records", async (t) => {
  const { staff, otherStaff, manager, admin, form } = await personnelFixture(t);
  const save = () => updatePersonnel(staff.id, staff.updatedAt, form());
  const read = () => readPersonnelForEdit(staff.id);
  await withRequest(async () => {
    await assert.rejects(read(), redirectTo("/sign-in"));
    assert.match((await save()).error, /فقط برای سرپرستار/);
  });
  for (const [person, home] of [[staff, "/"], [admin, "/"]] as const) {
    await asUser(person.id, async () => {
      await assert.rejects(read(), redirectTo(home));
      assert.match((await save()).error, /فقط برای سرپرستار/);
    });
  }

  await asUser(manager.id, async () => {
    for (const id of [randomUUID(), "invalid"]) {
      assert.equal(await readPersonnelForEdit(id), null);
      assert.match((await updatePersonnel(id, staff.updatedAt, form())).error, /پیدا نشد/);
    }
    const original = await read();
    assert.ok(original);
    assert.deepEqual(original.values, {
      firstName: "", lastName: "", jobTitle: "", professionalLicenseNumber: "", nationalId: "",
      dateOfBirth: null, yearsOfExperience: "", monthlyWorkingHours: "", phoneNumber: "", homeAddress: "",
      employeeNumber: null, photoUrl: null,
    });
    await assert.rejects(updatePersonnel(original.id, original.updatedAt, form({
      id: otherStaff.id, userId: otherStaff.id, role: "ADMIN", isActive: "true",
      username: "changed-username", newPassword: "different-password", passwordHash: "bad",
    })), redirectTo("/staff?updated=1"));
  });
  const saved = await db.user.findUniqueOrThrow({ where: { id: staff.id }, include: { nurse: true } });
  assert.equal(saved.fullName, "مریم آزمایشی");
  assert.equal(saved.nurse, null);
  assert.deepEqual([saved.role, saved.username, saved.passwordHash], [staff.role, staff.username, staff.passwordHash]);
  assert.deepEqual(await db.user.findUniqueOrThrow({ where: { id: otherStaff.id } }), otherStaff);
});

test("permanent personnel deletion is Head Nurse-only and removes only target-dependent records", async (t) => {
  const { staff, otherStaff, manager, otherManager, admin, prefix } = await personnelFixture(t);
  const schedule = await db.shiftSchedule.create({ data: { year: 1517, month: 1 } });
  const nurse = await db.nurse.create({
    data: { userId: staff.id, employeeNumber: `${prefix}-delete`, isActive: true },
  });
  await db.personnelPhoto.create({ data: { userId: staff.id, content: Buffer.from("deleted-photo") } });
  const assignment = await db.shiftAssignment.create({
    data: {
      scheduleId: schedule.id,
      nurseId: nurse.id,
      date: jalaliDayToDatabaseDate(1517, 1, 1),
      shiftType: "DAY",
    },
  });
  const targetRequest = await db.request.create({
    data: {
      requesterId: staff.id,
      requesterName: staff.fullName,
      requesterRole: staff.role,
      reviewerId: otherManager.id,
      category: "LEAVE",
      body: "حذف شود",
    },
  });
  const targetNotification = await db.notification.create({
    data: {
      recipientId: staff.id,
      requestId: targetRequest.id,
      summary: "اعلان حذف‌شده",
      body: "این اعلان باید حذف شود.",
    },
  });
  const unrelatedRequest = await db.request.create({
    data: {
      requesterId: otherStaff.id,
      requesterName: otherStaff.fullName,
      requesterRole: otherStaff.role,
      reviewerId: staff.id,
      category: "SHIFT_SWAP",
      body: "نباید حذف شود",
    },
  });
  const unrelatedNotification = await db.notification.create({
    data: {
      recipientId: otherStaff.id,
      requestId: unrelatedRequest.id,
      summary: "اعلان مرتبط",
      body: "این اعلان حفظ شود.",
    },
  });
  await asUser(staff.id, async () => {});
  const targetSession = await db.session.findFirstOrThrow({ where: { userId: staff.id } });

  t.after(async () => {
    await db.notification.deleteMany({
      where: { OR: [{ id: targetNotification.id }, { id: unrelatedNotification.id }] },
    });
    await db.shiftAssignment.deleteMany({ where: { id: assignment.id } });
    await db.request.deleteMany({ where: { id: { in: [targetRequest.id, unrelatedRequest.id] } } });
    await db.nurse.deleteMany({ where: { id: nurse.id } });
    await db.user.deleteMany({ where: { id: { in: [staff.id, otherStaff.id, manager.id, otherManager.id, admin.id] } } });
    await db.shiftSchedule.deleteMany({ where: { id: schedule.id, assignments: { none: {} } } });
  });

  assert.equal((await withRequest(() => deletePersonnel(staff.id))).ok, false);
  for (const user of [staff, admin]) {
    assert.equal(await asUser(user.id, async () => {
      const result = await deletePersonnel(staff.id);
      return result.ok;
    }), false);
  }
  await asUser(manager.id, async () => {
    const missing = await deletePersonnel(randomUUID());
    if (missing.ok) assert.fail("missing personnel unexpectedly deleted");
    assert.match(missing.error, /پیدا نشد/);
    for (const [id, pattern] of [
      [manager.id, /قابل حذف نیست/],
      [admin.id, /حفاظت‌شده/],
      [otherManager.id, /حفاظت‌شده/],
    ] as const) {
      const result = await deletePersonnel(id);
      if (result.ok) assert.fail("protected personnel unexpectedly deleted");
      assert.match(result.error, pattern);
    }
  });

  await asUser(manager.id, async () => {
    assert.equal((await deletePersonnel(staff.id)).ok, true);
  });
  assert.equal(await db.user.findUnique({ where: { id: staff.id } }), null);
  assert.equal(await db.nurse.findUnique({ where: { id: nurse.id } }), null);
  assert.equal(await db.shiftAssignment.findUnique({ where: { id: assignment.id } }), null);
  assert.equal(await db.request.findUnique({ where: { id: targetRequest.id } }), null);
  assert.equal(await db.notification.findUnique({ where: { id: targetNotification.id } }), null);
  assert.equal(await db.session.findUnique({ where: { tokenHash: targetSession.tokenHash } }), null);
  assert.equal(await db.personnelPhoto.findUnique({ where: { userId: staff.id } }), null);

  assert.ok(await db.user.findUnique({ where: { id: otherStaff.id } }));
  assert.ok(await db.request.findUnique({ where: { id: unrelatedRequest.id } }));
  assert.ok(await db.notification.findUnique({ where: { id: unrelatedNotification.id } }));
  assert.equal((await db.request.findUniqueOrThrow({ where: { id: unrelatedRequest.id } })).reviewerId, null);
});

test("personnel editing prefills fields and updates the existing profile and photo atomically", async (t) => {
  const related: { scheduleId?: string; editedId?: string } = {};
  t.after(async () => {
    const { scheduleId, editedId } = related;
    if (editedId) {
      await db.notification.deleteMany({ where: { recipientId: editedId } });
      await db.request.deleteMany({ where: { requesterId: editedId } });
    }
    if (scheduleId) {
      await db.shiftAssignment.deleteMany({ where: { scheduleId } });
      await db.shiftSchedule.delete({ where: { id: scheduleId } });
    }
  });
  const { manager, prefix, form } = await personnelFixture(t);
  const png = async (background: string) => new File([new Uint8Array(await sharp({
    create: { width: 20, height: 20, channels: 3, background },
  }).png().toBuffer())], "photo.png", { type: "image/png" });
  const originalPhoto = await png("#00635c");
  const replacement = await png("#9b2735");
  const originalFields = { professionalLicenseNumber: "001", yearsOfExperience: "۷", homeAddress: "نشانی اول" };
  const takenNumber = prefix + "-other";
  await asUser(manager.id, async () => {
    await assert.rejects(createPersonnel(form(originalFields, originalPhoto)), redirectTo("/staff?created=1"));
    await assert.rejects(createPersonnel(form({
      username: prefix + "-other", employeeNumber: takenNumber, professionalLicenseNumber: "002",
    })), redirectTo("/staff?created=1"));
  });
  const account = await db.user.findUniqueOrThrow({ where: { username: prefix + "-staff" } });
  related.editedId = account.id;
  const nurse = await db.nurse.update({ where: { userId: account.id }, data: { isActive: false } });
  const schedule = await db.shiftSchedule.create({ data: { year: 1516, month: 1 } });
  related.scheduleId = schedule.id;
  const assignment = await db.shiftAssignment.create({ data: {
    nurseId: nurse.id, scheduleId: schedule.id, date: jalaliDayToDatabaseDate(1516, 1, 1), shiftType: "DAY",
  } });
  const request = await db.request.create({ data: {
    requesterId: account.id, requesterName: account.fullName, requesterRole: account.role, category: "LEAVE", body: "درخواست آزمایشی",
  } });
  const notification = await db.notification.create({ data: {
    recipientId: account.id, requestId: request.id, summary: "اعلان آزمایشی", body: "متن اعلان",
  } });
  await asUser(account.id, async () => {});
  const session = await db.session.findFirstOrThrow({ where: { userId: account.id } });
  const photo = await db.personnelPhoto.findUniqueOrThrow({ where: { userId: account.id } });

  await asUser(manager.id, async () => {
    const original = await readPersonnelForEdit(account.id);
    assert.ok(original);
    assert.deepEqual(original.values, {
      firstName: "مریم", lastName: "آزمایشی", jobTitle: "پرستار رسمی", professionalLicenseNumber: "001",
      nationalId: "0012345679", dateOfBirth: { year: 1403, month: 12, day: 30 }, yearsOfExperience: "7",
      monthlyWorkingHours: "176.5", phoneNumber: "09121234567", homeAddress: "نشانی اول",
      employeeNumber: prefix, photoUrl: account.profileImageUrl,
    });
    assert.match((await updatePersonnel(account.id, original.updatedAt, form({ jobTitle: "ناشناخته" }))).error, /سمت را از فهرست/);
    assert.match((await updatePersonnel(account.id, original.updatedAt, form({ nationalId: "0012345678" }))).error, /رقم کنترل/);
    assert.match((await updatePersonnel(account.id, original.updatedAt, form({ birthYear: "۱۴۰۴" }))).error, /تاریخ تولد/);
    assert.match((await updatePersonnel(account.id, original.updatedAt, form({}, new File(["bad"], "photo.png", { type: "image/png" })))).error, /عکس معتبر نیست/);
    assert.match((await updatePersonnel(account.id, original.updatedAt, form({
      employeeNumber: takenNumber, firstName: "ثبت نشود",
    }, replacement))).error, /شمارهٔ پرسنلی قبلاً ثبت شده/);
    assert.deepEqual(await db.user.findUnique({ where: { id: account.id } }), account);
    assert.deepEqual(await db.personnelPhoto.findUnique({ where: { userId: account.id } }), photo);

    // National ID, phone, and license follow the existing non-unique schema.
    const changes = { ...originalFields, firstName: "زهرا", lastName: "ویرایش", jobTitle: "پرستار شرکتی",
      professionalLicenseNumber: "002", employeeNumber: prefix + "-edited" };
    await assert.rejects(updatePersonnel(account.id, original.updatedAt, form(changes)), redirectTo("/staff?updated=1"));
    const retained = await db.user.findUniqueOrThrow({ where: { id: account.id }, include: { nurse: true } });
    assert.equal(retained.fullName, "زهرا ویرایش");
    assert.equal(retained.jobTitle, "پرستار شرکتی");
    assert.equal(retained.professionalLicenseNumber, "002");
    assert.deepEqual([retained.nurse?.id, retained.nurse?.employeeNumber, retained.nurse?.isActive], [nurse.id, changes.employeeNumber, false]);
    assert.equal(retained.profileImageUrl, account.profileImageUrl);
    assert.deepEqual(await db.personnelPhoto.findUnique({ where: { userId: account.id } }), photo);
    assert.match((await updatePersonnel(account.id, original.updatedAt, form(changes, replacement))).error, /اطلاعات پرسنل تغییر کرده است/);
    await assert.rejects(updatePersonnel(account.id, retained.updatedAt, form(changes, replacement)), redirectTo("/staff?updated=1"));
  });
  const updated = await db.user.findUniqueOrThrow({ where: { id: account.id } });
  assert.deepEqual([updated.username, updated.passwordHash, updated.role], [account.username, account.passwordHash, account.role]);
  assert.equal(updated.profileImageUrl, account.profileImageUrl);
  const updatedPhoto = await db.personnelPhoto.findUniqueOrThrow({ where: { userId: account.id } });
  assert.notDeepEqual(updatedPhoto.content, photo.content);
  const decoded = await sharp(updatedPhoto.content).metadata();
  assert.deepEqual([decoded.format, decoded.width, decoded.height], ["webp", 20, 20]);
  assert.deepEqual(await db.shiftAssignment.findUnique({ where: { id: assignment.id } }), assignment);
  assert.deepEqual(await db.request.findUnique({ where: { id: request.id } }), request);
  assert.deepEqual(await db.notification.findUnique({ where: { id: notification.id } }), notification);
  assert.deepEqual(await db.session.findUnique({ where: { tokenHash: session.tokenHash } }), session);
  assert.equal(await db.user.count({ where: { username: { startsWith: prefix } } }), 2);
  assert.equal(await db.nurse.count({ where: { employeeNumber: { startsWith: prefix } } }), 2);
});
