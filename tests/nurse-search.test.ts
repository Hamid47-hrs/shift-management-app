import assert from "node:assert/strict";
import test from "node:test";
import { filterNurses } from "../src/features/schedule/nurse-search";

const roster = [{ name: "کیمیا نیک‌پی" }, { name: "Ali Carter" }, { name: "مریم حسینی" }];

test("nurse search handles Persian and Arabic letters, diacritics, and spacing", () => {
  for (const query of ["كيميا", "نِيك پى", "نیکپی"]) {
    assert.deepEqual(filterNurses(roster, query), [roster[0]]);
  }
  assert.deepEqual(filterNurses(roster, "مريم  حسيني"), [roster[2]]);
});

test("case-insensitive substring search and clearing preserve the original roster", () => {
  assert.deepEqual(filterNurses(roster, "I car"), [roster[1]]);
  assert.deepEqual(filterNurses(roster, "unknown"), []);
  assert.equal(filterNurses(roster, "   "), roster);
  assert.equal(filterNurses(roster, ""), roster);
  assert.equal(roster.length, 3);
});
