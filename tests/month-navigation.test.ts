import assert from "node:assert/strict";
import test from "node:test";
import { MAX_JALAALI_YEAR, MIN_JALAALI_YEAR } from "jalaali-js";
import { monthCalendar } from "../src/lib/calendar/jalali";
import { adjacentMonth, monthHref, monthQuery } from "../src/lib/calendar/month-selection";

test("month links cross Nowruz in both directions", () => {
  const esfand = { year: 1403, month: 12 };
  const farvardin = { year: 1404, month: 1 };
  assert.deepEqual(adjacentMonth(esfand, 1), farvardin);
  assert.deepEqual(adjacentMonth(farvardin, -1), esfand);
  assert.equal(monthHref(farvardin), "/?year=1404&month=1");
  assert.equal(monthHref(esfand, "/sign-in"), "/sign-in?year=1403&month=12");
  assert.deepEqual(adjacentMonth({ year: 1405, month: 8 }, 1), { year: 1405, month: 9 });
});

test("the first and last supported months render and stop at the calendar limits", () => {
  for (const [year, month, step] of [[MIN_JALAALI_YEAR, 1, -1], [MAX_JALAALI_YEAR, 12, 1]] as const) {
    assert.equal(adjacentMonth({ year, month }, step), null);
    assert.ok(monthCalendar(year, month).days.length >= 29);
  }
});

test("server validation accepts Persian and Arabic digits and rejects incomplete or ambiguous month URLs", () => {
  for (const pair of [["۱۴۰۳", "۱۲"], ["١٤٠٣", "١٢"], ["1403", "12"]]) {
    assert.deepEqual(monthQuery.parse({ year: pair[0], month: pair[1] }), { year: 1403, month: 12 });
  }
  for (const value of [
    { year: "1403" }, { month: "1" }, { year: "1403", month: ["1", "2"] },
    { year: String(MAX_JALAALI_YEAR + 1), month: "1" }, { year: "0x57b", month: "1" },
    { year: "1403", month: "13" }, { year: "1403", month: "0" }, { year: "1403", month: "1.5" },
  ]) assert.equal(monthQuery.safeParse(value).success, false);
});

test("Esfand spans Gregorian February in common and leap years", () => {
  const leapFebruary = monthCalendar(1402, 12).days.map((day) => day.key);
  const commonFebruary = monthCalendar(1403, 12).days.map((day) => day.key);
  assert.deepEqual(leapFebruary.slice(leapFebruary.indexOf("2024-02-28"), leapFebruary.indexOf("2024-03-02")),
    ["2024-02-28", "2024-02-29", "2024-03-01"]);
  assert.deepEqual(commonFebruary.slice(commonFebruary.indexOf("2025-02-28"), commonFebruary.indexOf("2025-03-02")),
    ["2025-02-28", "2025-03-01"]);
  assert.equal(leapFebruary.length, 29);
  assert.equal(commonFebruary.length, 30);
});
