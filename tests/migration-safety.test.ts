import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(new URL(
  "../prisma/migrations/20261208205000_remove_off_add_long/migration.sql",
  import.meta.url,
), "utf8");

test("shift migration removes only OFF assignments and preserves remaining shift values", () => {
  assert.match(migration, /BEGIN;/);
  assert.match(migration, /DELETE FROM "ShiftAssignment"\s+WHERE "shiftType" = 'OFF';/);
  assert.match(migration, /CREATE TYPE "ShiftType_new" AS ENUM \('DAY', 'EVENING', 'NIGHT', 'LONG', 'LEAVE'\);/);
  assert.match(migration, /USING \("shiftType"::text::"ShiftType_new"\)/);
  assert.match(migration, /ALTER TYPE "ShiftType_new" RENAME TO "ShiftType";/);
  assert.match(migration, /COMMIT;/);
  assert.doesNotMatch(migration, /DELETE FROM "(?!ShiftAssignment")|DROP TABLE|TRUNCATE|CASCADE/);
});
