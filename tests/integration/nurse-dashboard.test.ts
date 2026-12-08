import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import { readPersonalSchedule } from "../../src/server/nurse-dashboard/personal-schedule";
import { listStaff } from "../../src/server/staff/list";
import { database } from "../../src/server/db/connection";
import { databaseUrlSchema } from "../../src/lib/config/database";
import { jalaliDayToDatabaseDate } from "../../src/lib/calendar/jalali";
import { monthHref } from "../../src/lib/calendar/month-selection";
import { startSession } from "../../src/server/auth/session";
import { withRequest } from "./support/request";

process.env.DATABASE_URL = databaseUrlSchema.parse(process.env.TEST_DATABASE_URL);
const db = database();
after(() => db.$disconnect());

function asUser<T>(id: string, run: () => Promise<T>) {
  return withRequest(async () => {
    await startSession(id);
    return run();
  });
}

function redirectTo(path: string) {
  return (error: unknown) =>
    error instanceof Error &&
    error.message === "NEXT_REDIRECT" &&
    "digest" in error &&
    typeof error.digest === "string" &&
    error.digest.split(";")[2] === path;
}

test("personal schedule requires a Nurse session and returns only that user's selected-month shifts", async (t) => {
  const suffix = randomUUID();
  const prefix = `nurse-dashboard-${suffix}`;
  const month = { year: 1600, month: 1 };
  while (await db.shiftSchedule.count({ where: { year: month.year, month: { in: [1, 2] } } })) {
    month.year += 1;
  }
  const nextMonth = { year: month.year, month: 2 };
  const createdUsers: string[] = [];
  const createdNurses: string[] = [];
  const scheduleIds: string[] = [];

  t.after(async () => {
    await db.shiftAssignment.deleteMany({ where: { nurseId: { in: createdNurses } } });
    await db.nurse.deleteMany({ where: { id: { in: createdNurses } } });
    await db.user.deleteMany({ where: { id: { in: createdUsers } } });
    await db.shiftSchedule.deleteMany({ where: { id: { in: scheduleIds }, assignments: { none: {} } } });
  });

  const [nurseUser, otherNurseUser, headNurse, admin] = await Promise.all([
    db.user.create({ data: { username: `${prefix}-nurse`, fullName: "Test Nurse", role: "NURSE", passwordHash: "disabled" } }),
    db.user.create({ data: { username: `${prefix}-other`, fullName: "Other Nurse", role: "NURSE", passwordHash: "disabled" } }),
    db.user.create({ data: { username: `${prefix}-head`, fullName: "Test Head Nurse", role: "HEAD_NURSE", passwordHash: "disabled" } }),
    db.user.create({ data: { username: `${prefix}-admin`, fullName: "Test Admin", role: "ADMIN", passwordHash: "disabled" } }),
  ]);
  createdUsers.push(nurseUser.id, otherNurseUser.id, headNurse.id, admin.id);
  const [nurse, otherNurse] = await Promise.all([
    db.nurse.create({ data: { userId: nurseUser.id, employeeNumber: `${prefix}-1` } }),
    db.nurse.create({ data: { userId: otherNurseUser.id, employeeNumber: `${prefix}-2` } }),
  ]);
  createdNurses.push(nurse.id, otherNurse.id);
  const [currentSchedule, followingSchedule] = await Promise.all([
    db.shiftSchedule.create({ data: month }),
    db.shiftSchedule.create({ data: nextMonth }),
  ]);
  scheduleIds.push(currentSchedule.id, followingSchedule.id);
  await db.shiftAssignment.createMany({
    data: [
      { nurseId: nurse.id, scheduleId: currentSchedule.id, date: jalaliDayToDatabaseDate(month.year, 1, 1), shiftType: "DAY" },
      { nurseId: nurse.id, scheduleId: currentSchedule.id, date: jalaliDayToDatabaseDate(month.year, 1, 2), shiftType: "EVENING" },
      { nurseId: nurse.id, scheduleId: currentSchedule.id, date: jalaliDayToDatabaseDate(month.year, 1, 3), shiftType: "OFF" },
      { nurseId: nurse.id, scheduleId: currentSchedule.id, date: jalaliDayToDatabaseDate(month.year, 1, 4), shiftType: "LEAVE" },
      { nurseId: nurse.id, scheduleId: currentSchedule.id, date: jalaliDayToDatabaseDate(month.year, 1, 6), shiftType: "NIGHT" },
      { nurseId: nurse.id, scheduleId: followingSchedule.id, date: jalaliDayToDatabaseDate(month.year, 2, 1), shiftType: "NIGHT" },
      { nurseId: otherNurse.id, scheduleId: currentSchedule.id, date: jalaliDayToDatabaseDate(month.year, 1, 5), shiftType: "NIGHT" },
      { nurseId: nurse.id, scheduleId: currentSchedule.id, date: jalaliDayToDatabaseDate(month.year, 2, 2), shiftType: "DAY" },
    ],
  });
  const night = await db.shiftAssignment.findUniqueOrThrow({
    where: { nurseId_date: { nurseId: nurse.id, date: jalaliDayToDatabaseDate(month.year, 1, 6) } },
    select: { id: true },
  });
  await db.shiftAssignment.create({
    data: {
      nurseId: nurse.id,
      scheduleId: currentSchedule.id,
      date: jalaliDayToDatabaseDate(month.year, 1, 7),
      shiftType: "OFF",
      isGeneratedNightRest: true,
      nightRestForId: night.id,
    },
  });

  await withRequest(() => assert.rejects(readPersonalSchedule(month), redirectTo(monthHref(month, "/sign-in"))));
  for (const user of [headNurse, admin]) {
    await asUser(user.id, () => assert.rejects(readPersonalSchedule(month), redirectTo(monthHref(month))));
  }
  const before = await db.shiftAssignment.count({ where: { scheduleId: currentSchedule.id } });
  const ownMonth = await asUser(nurseUser.id, () => readPersonalSchedule(month));
  assert.equal(ownMonth.name, nurseUser.fullName);
  assert.equal(ownMonth.workingShiftCount, 4);
  assert.deepEqual(ownMonth.shifts, {
    [jalaliDayToDatabaseDate(month.year, 1, 1).toISOString().slice(0, 10)]: "DAY",
    [jalaliDayToDatabaseDate(month.year, 1, 2).toISOString().slice(0, 10)]: "EVENING",
    [jalaliDayToDatabaseDate(month.year, 1, 3).toISOString().slice(0, 10)]: "OFF",
    [jalaliDayToDatabaseDate(month.year, 1, 4).toISOString().slice(0, 10)]: "LEAVE",
    [jalaliDayToDatabaseDate(month.year, 1, 6).toISOString().slice(0, 10)]: "NIGHT",
    [jalaliDayToDatabaseDate(month.year, 1, 7).toISOString().slice(0, 10)]: "OFF",
  });
  const following = await asUser(nurseUser.id, () => readPersonalSchedule(nextMonth));
  assert.equal(following.workingShiftCount, 2);
  assert.deepEqual(Object.values(following.shifts), ["NIGHT"]);
  const staffPage = await asUser(headNurse.id, () => listStaff(month));
  assert.equal(staffPage.people.find(({ id }) => id === nurseUser.id)?.workingShifts, ownMonth.workingShiftCount);
  assert.equal(staffPage.people.find(({ id }) => id === nurseUser.id)?.workingShiftAssignmentCount, 4);
  assert.equal(await db.shiftAssignment.count({ where: { scheduleId: currentSchedule.id } }), before);
});
