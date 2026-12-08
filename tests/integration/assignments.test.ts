import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { databaseUrlSchema } from "../../src/lib/config/database";
import type { AssignmentCommand } from "../../src/features/schedule/assignment-schema";
import { AssignmentConflict, writeAssignment } from "../../src/server/schedule/write-assignment";

test("assignment writes persist atomically and preserve other editors’ changes", async (context) => {
  const connectionString = databaseUrlSchema.parse(process.env.TEST_DATABASE_URL);
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  context.after(() => db.$disconnect());
  const suffix = randomUUID();
  const nurseIds: string[] = [];
  const userIds: string[] = [];
  const year = 1501;
  const months = [5, 6, 7];
  // Use an otherwise unused period in the dedicated test database.
  assert.equal(await db.shiftSchedule.count({ where: { year, month: { in: months } } }), 0);
  try {
    for (const isActive of [true, true, false]) {
      const username = `test-${nurseIds.length}-${suffix}`;
      const user = await db.user.create({ data: {
        username, fullName: username, role: "NURSE", passwordHash: "disabled",
        nurse: { create: { employeeNumber: username, isActive } },
      }, include: { nurse: true } });
      userIds.push(user.id);
      nurseIds.push(user.nurse!.id);
    }
    const create: Extract<AssignmentCommand, { kind: "create" }> = {
      kind: "create", nurseId: nurseIds[0], date: { year, month: 5, day: 1 }, shiftType: "LONG",
    };
    const attempts = await Promise.allSettled([writeAssignment(db, create), writeAssignment(db, create)]);
    assert.equal(attempts.filter((result) => result.status === "fulfilled").length, 1);
    assert.ok(attempts.some((result) => result.status === "rejected" && result.reason instanceof AssignmentConflict));
    const before = await db.shiftAssignment.findFirstOrThrow({ where: { nurseId: nurseIds[0] } });
    assert.equal(before.shiftType, "LONG");

    const update = { ...create, kind: "update" as const, id: before.id, revision: before.revision };
    const nextDate = { year, month: 6, day: 2 };
    await writeAssignment(db, { ...create, nurseId: nurseIds[1], date: nextDate });
    await assert.rejects(writeAssignment(db, { ...update, nurseId: nurseIds[1], date: nextDate }), AssignmentConflict);
    assert.deepEqual(await db.shiftAssignment.findUnique({ where: { id: before.id } }), before);

    await assert.rejects(writeAssignment(db, { ...create, date: { year, month: 7, day: 3 }, nurseId: nurseIds[2] }), AssignmentConflict);
    await assert.rejects(writeAssignment(db, { ...update, nurseId: nurseIds[2] }), AssignmentConflict);
    await db.nurse.update({ where: { id: nurseIds[0] }, data: { isActive: false } });
    await writeAssignment(db, { ...update, shiftType: "NIGHT" });
    const moved = { ...update, revision: 1, nurseId: nurseIds[1], date: { ...nextDate, month: 7 }, shiftType: "LEAVE" as const };
    await writeAssignment(db, moved);
    const assignment = await db.shiftAssignment.findUniqueOrThrow({ where: { id: before.id }, include: { schedule: true } });
    assert.equal(assignment.nurseId, nurseIds[1]);
    assert.equal(assignment.schedule.month, 7);
    assert.equal(assignment.revision, 2);
    assert.equal(assignment.shiftType, "LEAVE");
    const remove = { kind: "delete" as const, id: before.id, revision: 1 };
    await assert.rejects(writeAssignment(db, remove), AssignmentConflict);
    await assert.rejects(writeAssignment(db, moved), AssignmentConflict);
    await writeAssignment(db, { ...remove, revision: 2 });
    assert.equal(await db.shiftAssignment.findUnique({ where: { id: before.id } }), null);
    assert.equal(await db.shiftAssignment.count({ where: { nurseId: nurseIds[1] } }), 2);
  } finally {
    await db.shiftAssignment.deleteMany({ where: { nurseId: { in: nurseIds } } });
    await db.shiftSchedule.deleteMany({ where: { year, month: { in: months }, assignments: { none: {} } } });
    await db.nurse.deleteMany({ where: { id: { in: nurseIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  }
});
