-- CreateEnum
CREATE TYPE "ModuleType" AS ENUM ('VIDEO', 'DOCUMENT', 'QUIZ', 'FILE_UPLOAD', 'TEXT_CONTENT', 'EXTERNAL_LINK');

-- AlterTable
ALTER TABLE "OnboardingModule" ADD COLUMN     "type" "ModuleType" NOT NULL DEFAULT 'TEXT_CONTENT';

-- AlterTable
ALTER TABLE "UserModuleProgress" ADD COLUMN     "submissionData" JSONB,
ADD COLUMN     "watchTimeSecs" INTEGER;
