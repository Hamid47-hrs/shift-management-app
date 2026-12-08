import assert from "node:assert/strict";
import test from "node:test";
import { assignmentCommand } from "../src/features/schedule/assignment-schema";

const id = "cccfd503-bf6e-43bf-9414-f3a55cea619e";
const sample = { kind: "create", nurseId: id, date: { year: "۱۴۰۳", month: "۱۲", day: "۳۰" }, shiftType: "DAY" };

test("assignment validation accepts the five available shift types and a real Jalali leap day", () => {
  for (const shiftType of ["DAY", "EVENING", "NIGHT", "LONG", "LEAVE"]) {
    const result = assignmentCommand.parse({ ...sample, shiftType });
    assert.deepEqual(result, { ...sample, shiftType, date: { year: 1403, month: 12, day: 30 } });
  }
  assert.equal(assignmentCommand.safeParse({ ...sample, shiftType: "OFF" }).success, false);
});

test("invalid dates, missing revisions and malformed assignment commands are rejected", () => {
  for (const input of [
    { ...sample, date: { ...sample.date, year: "1404" } },
    { ...sample, nurseId: "unknown" }, { ...sample, shiftType: "" },
    { ...sample, kind: "update", id }, { kind: "delete", id, revision: -1 },
    { kind: "delete", id, revision: "0" }, { kind: "replace", id },
  ]) assert.equal(assignmentCommand.safeParse(input).success, false);
});
