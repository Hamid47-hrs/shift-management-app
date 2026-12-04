BEGIN;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "jobTitle" TEXT;

-- CreateTable
CREATE TABLE "PersonnelPhoto" (
    "userId" UUID NOT NULL,
    "content" BYTEA NOT NULL,

    CONSTRAINT "PersonnelPhoto_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "PersonnelPhoto" ADD CONSTRAINT "PersonnelPhoto_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
