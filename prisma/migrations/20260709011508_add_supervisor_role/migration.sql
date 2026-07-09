-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'SUPERVISOR';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "division" TEXT,
ADD COLUMN     "peerPartnerId" TEXT,
ADD COLUMN     "supervisorId" TEXT;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_peerPartnerId_fkey" FOREIGN KEY ("peerPartnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
