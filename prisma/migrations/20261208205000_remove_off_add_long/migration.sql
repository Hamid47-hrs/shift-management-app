BEGIN;

ALTER TABLE "ShiftAssignment"
    DROP CONSTRAINT "ShiftAssignment_nightRestForId_fkey";

DELETE FROM "ShiftAssignment"
WHERE "shiftType" = 'OFF';

ALTER TABLE "ShiftAssignment"
    DROP CONSTRAINT "ShiftAssignment_nightRestForId_shiftType_check",
    DROP CONSTRAINT "ShiftAssignment_isGeneratedNightRest_check";

DROP INDEX "ShiftAssignment_nightRestForId_key";

ALTER TABLE "ShiftAssignment"
    DROP COLUMN "nightRestForId",
    DROP COLUMN "isGeneratedNightRest";

CREATE TYPE "ShiftType_new" AS ENUM ('DAY', 'EVENING', 'NIGHT', 'LONG', 'LEAVE');

ALTER TABLE "ShiftAssignment"
    ALTER COLUMN "shiftType" TYPE "ShiftType_new"
    USING ("shiftType"::text::"ShiftType_new");

DROP TYPE "ShiftType";

ALTER TYPE "ShiftType_new" RENAME TO "ShiftType";

COMMIT;
