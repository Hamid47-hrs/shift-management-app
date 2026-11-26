import assert from "node:assert/strict";
import test from "node:test";
import { currentJalaliMonth, monthCalendar } from "../src/lib/calendar/jalali";
import { hashPassword, verifyPassword } from "../src/server/auth/password";

test("the roster includes each calendar date through the end of the Jalali month", () => {
  for (const [year, month, length] of [[1403, 1, 31], [1403, 12, 30], [1404, 12, 29]]) {
    const { days } = monthCalendar(year, month);
    assert.equal(days.length, length);
    assert.equal(days[0].number, 1);
    assert.equal(days.at(-1)?.number, length);
    for (let i = 1; i < days.length; i++) {
      assert.equal(Date.parse(days[i].key) - Date.parse(days[i - 1].key), 86_400_000);
    }
  }
});

test("the dashboard switches month at Tehran midnight on Nowruz", () => {
  assert.deepEqual(currentJalaliMonth(new Date("2025-03-20T20:29:59Z")), { year: 1403, month: 12 });
  assert.deepEqual(currentJalaliMonth(new Date("2025-03-20T20:30:00Z")), { year: 1404, month: 1 });
});

test("sign-in verifies the password hash format used by the seed", async () => {
  const password = "sample for verification";
  const stored = await hashPassword(password);
  assert.equal(await verifyPassword(password, stored), true);
  assert.equal(await verifyPassword("different", stored), false);
  assert.equal(await verifyPassword(password, undefined), false);
  assert.equal(await verifyPassword(password, "malformed"), false);
});
