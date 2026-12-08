import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DashboardNavigation } from "../src/features/schedule/dashboard-navigation";
import { personnelTitle } from "../src/features/schedule/personnel-title";
import { UserRole } from "../src/generated/prisma/enums";
import { currentJalaliMonth, jalaliDayToDatabaseDate, jalaliMonthDateRange } from "../src/lib/calendar/jalali";
import { countMonthlyShiftUnits } from "../src/lib/schedule/shift-count";

test("monthly totals weight DAY and EVENING once, NIGHT twice, and OFF and LEAVE zero", () => {
  assert.equal(countMonthlyShiftUnits([
    { shiftType: "DAY" },
    { shiftType: "EVENING" },
    { shiftType: "NIGHT" },
    { shiftType: "OFF" },
    { shiftType: "LEAVE" },
  ]), 4);
  assert.equal(countMonthlyShiftUnits([{ shiftType: "OFF" }, { shiftType: "NIGHT" }]), 2);
});

test("Jalali month ranges include their first and last Gregorian dates, but not the next month", () => {
  const range = jalaliMonthDateRange(1403, 12);
  const firstDay = jalaliDayToDatabaseDate(1403, 12, 1);
  const nextMonth = jalaliDayToDatabaseDate(1404, 1, 1);

  assert.equal(range.gte.toISOString(), firstDay.toISOString());
  assert.equal(range.lt.toISOString(), nextMonth.toISOString());
  assert.ok(jalaliDayToDatabaseDate(1403, 12, 30) < range.lt);
  assert.ok(!(nextMonth < range.lt));
});

test("the selected Jalali month changes at Tehran midnight", () => {
  assert.deepEqual(currentJalaliMonth(new Date("2025-03-20T20:29:59Z")), { year: 1403, month: 12 });
  assert.deepEqual(currentJalaliMonth(new Date("2025-03-20T20:30:00Z")), { year: 1404, month: 1 });
});

test("the header title uses the stored personnel title and falls back only when it is missing", () => {
  assert.equal(personnelTitle("کمک‌پرستار", "پرستار"), "کمک‌پرستار");
  assert.equal(personnelTitle("بهیار", "پرستار"), "بهیار");
  assert.equal(personnelTitle("  ", "پرستار"), "پرستار");
  assert.equal(personnelTitle(null, "پرستار"), "پرستار");
});

test("NURSE and HEAD_NURSE see the existing schedule route without changing Head Nurse links", () => {
  const nurse = renderToStaticMarkup(createElement(DashboardNavigation, { role: UserRole.NURSE }));
  assert.match(nurse, /href="\/"/);
  assert.match(nurse, /برنامهٔ شیفت‌ها/);
  assert.doesNotMatch(nurse, /\/staff/);

  const headNurse = renderToStaticMarkup(createElement(DashboardNavigation, {
    role: UserRole.HEAD_NURSE,
    scheduleCurrent: false,
    staffCurrent: true,
  }));
  assert.match(headNurse, /<a href="\/">/);
  assert.match(headNurse, /<a aria-current="page" href="\/staff">/);
});
