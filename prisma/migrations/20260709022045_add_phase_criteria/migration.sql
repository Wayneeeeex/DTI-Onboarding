-- CreateEnum
CREATE TYPE "CriterionType" AS ENUM ('REQUIREMENT_APPROVED', 'MILESTONE_COMPLETED', 'MEETING_COMPLETED', 'JOURNAL_MIN_COUNT');

-- CreateTable
CREATE TABLE "PhaseCriterion" (
    "id" TEXT NOT NULL,
    "phaseId" TEXT NOT NULL,
    "type" "CriterionType" NOT NULL,
    "targetRef" TEXT,
    "minCount" INTEGER,

    CONSTRAINT "PhaseCriterion_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "PhaseCriterion" ADD CONSTRAINT "PhaseCriterion_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "Phase"("id") ON DELETE CASCADE ON UPDATE CASCADE;
