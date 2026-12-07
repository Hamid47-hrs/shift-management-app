BEGIN;

ALTER TABLE "ShiftAssignment"
    ADD COLUMN "nightRestForId" UUID,
    ADD COLUMN "isGeneratedNightRest" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "ShiftAssignment_nightRestForId_key"
    ON "ShiftAssignment"("nightRestForId");

ALTER TABLE "ShiftAssignment"
    ADD CONSTRAINT "ShiftAssignment_nightRestForId_fkey"
        FOREIGN KEY ("nightRestForId") REFERENCES "ShiftAssignment"("id")
        ON DELETE NO ACTION ON UPDATE CASCADE,
    ADD CONSTRAINT "ShiftAssignment_nightRestForId_shiftType_check"
        CHECK ("nightRestForId" IS NULL OR "shiftType" = 'OFF'),
    ADD CONSTRAINT "ShiftAssignment_isGeneratedNightRest_check"
        CHECK (NOT "isGeneratedNightRest" OR ("nightRestForId" IS NOT NULL AND "shiftType" = 'OFF'));

COMMIT;
