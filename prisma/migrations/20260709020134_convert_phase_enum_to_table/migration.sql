/*
  Warnings:

  - You are about to drop the column `phase` on the `JournalEntry` table. All the data in the column will be lost.
  - You are about to drop the column `phase` on the `OnboardingRecord` table. All the data in the column will be lost.
  - You are about to drop the column `stage` on the `Requirement` table. All the data in the column will be lost.
  - Added the required column `phaseId` to the `JournalEntry` table without a default value. This is not possible if the table is not empty.
  - Added the required column `phaseId` to the `Requirement` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "JournalEntry" DROP COLUMN "phase",
ADD COLUMN     "phaseId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "OnboardingRecord" DROP COLUMN "phase",
ADD COLUMN     "phaseId" TEXT;

-- AlterTable
ALTER TABLE "Requirement" DROP COLUMN "stage",
ADD COLUMN     "phaseId" TEXT NOT NULL;

-- DropEnum
DROP TYPE "OnboardingPhase";

-- CreateTable
CREATE TABLE "Phase" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "order" INTEGER NOT NULL,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Phase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Phase_name_key" ON "Phase"("name");

-- AddForeignKey
ALTER TABLE "Requirement" ADD CONSTRAINT "Requirement_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "Phase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnboardingRecord" ADD CONSTRAINT "OnboardingRecord_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "Phase"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "Phase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
