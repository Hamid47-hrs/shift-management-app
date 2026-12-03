BEGIN;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "dateOfBirth" DATE,
ADD COLUMN     "firstName" TEXT,
ADD COLUMN     "homeAddress" TEXT,
ADD COLUMN     "lastName" TEXT,
ADD COLUMN     "monthlyWorkingHours" DECIMAL(6,2),
ADD COLUMN     "nationalId" TEXT,
ADD COLUMN     "phoneNumber" TEXT,
ADD COLUMN     "professionalLicenseNumber" TEXT,
ADD COLUMN     "profileImageUrl" TEXT,
ADD COLUMN     "yearsOfExperience" INTEGER;

COMMIT;
