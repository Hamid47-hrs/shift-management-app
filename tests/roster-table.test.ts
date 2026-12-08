import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { monthCalendar } from "../src/lib/calendar/jalali";
import { RosterTable } from "../src/features/schedule/roster-table";
import type { Roster } from "../src/server/schedule/month";

const calendar = monthCalendar(1403, 1);
const emptyNurse = {
  id: "nurse-id",
  name: "Test Nurse",
  employeeNumber: "N-1",
  isActive: true,
  shifts: {},
} satisfies Roster[number];

function render(roster: Roster) {
  return renderToStaticMarkup(createElement(RosterTable, {
    roster,
    calendar,
    todayKey: "",
    pending: false,
    onChangeShift: () => {},
    onEdit: () => {},
  }));
}

test("an empty roster cell has no shift badge and is announced as a free day", () => {
  const markup = render([emptyNurse]);
  assert.match(markup, /شیفت آزاد/);
  assert.doesNotMatch(markup, /shift-badge|shift-off|>-</);
});

test("LONG renders its L code with the distinct LONG style", () => {
  const [day] = calendar.days;
  const nurse = {
    ...emptyNurse,
    shifts: {
      [day.key]: {
        id: "long-assignment",
        revision: 0,
        shiftType: "LONG",
        isNightRestDay: false,
      },
    },
  } satisfies Roster[number];
  const markup = render([nurse]);

  assert.match(markup, /shift-long/);
  assert.match(markup, />L</);
  assert.match(markup, /شیفت بلند/);
});
