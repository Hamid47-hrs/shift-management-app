import assert from "node:assert/strict";
import test from "node:test";
import { RequestCategory } from "../src/generated/prisma/enums";
import { requestFilters } from "../src/features/requests/request-fields";
import { monthCalendar } from "../src/lib/calendar/jalali";
import { adjacentMonth, monthHref } from "../src/lib/calendar/month-selection";
import {
  buildPersonalWeeks,
  leaveRequestHref,
  personalShiftPresentation,
  personalWeekdays,
} from "../src/features/nurse-dashboard/personal-calendar";
import { shiftStyles } from "../src/features/schedule/shift-types";

test("personal calendar aligns every Jalali date Saturday through Friday exactly once", () => {
  assert.deepEqual(personalWeekdays, ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"]);
  let hasSixWeekMonth = false;
  for (let year = 1400; year <= 1403; year++) {
    for (let month = 1; month <= 12; month++) {
      const { days } = monthCalendar(year, month);
      const weeks = buildPersonalWeeks(days);
      const flattened = weeks.flat();
      const dates = flattened.filter((day) => day !== null);

      assert.equal(dates.length, days.length);
      assert.deepEqual(dates.map((day) => day!.key), days.map((day) => day.key));
      for (const [index, day] of flattened.entries()) {
        if (!day) continue;
        const weekday = (new Date(`${day.key}T00:00:00.000Z`).getUTCDay() + 1) % 7;
        assert.equal(index % 7, weekday);
      }
      assert.ok(weeks.length >= 4 && weeks.length <= 6);
      hasSixWeekMonth ||= weeks.length === 6;
    }
  }
  assert.ok(hasSixWeekMonth);
});

test("personal calendar displays each shift using the shared shift colors and labels", () => {
  const expected = [
    { type: "DAY", text: "روز (D)", className: "shift-day" },
    { type: "EVENING", text: "عصر (E)", className: "shift-evening" },
    { type: "NIGHT", text: "شب (N)", className: "shift-night" },
    { type: "OFF", text: "تعطیل", className: "shift-off" },
    { type: "LEAVE", text: "مرخصی", className: "shift-leave" },
  ] as const;
  for (const { type, text, className } of expected) {
    const display = personalShiftPresentation(type);
    assert.equal(display.text, text);
    assert.equal(display.className, className);
    assert.equal(display.className, shiftStyles[type].className);
  }
});

test("personal calendar navigation uses the selected Jalali month and existing leave request route", () => {
  const next = adjacentMonth({ year: 1403, month: 12 }, 1);
  assert.deepEqual(next, { year: 1404, month: 1 });
  assert.ok(next);
  assert.equal(monthHref(next), "/?year=1404&month=1");

  const leaveUrl = new URL(leaveRequestHref, "http://localhost");
  assert.equal(leaveUrl.pathname, "/requests");
  assert.equal(leaveUrl.searchParams.get("category"), RequestCategory.LEAVE);
  assert.deepEqual(requestFilters.parse(Object.fromEntries(leaveUrl.searchParams)), { category: RequestCategory.LEAVE });
});
