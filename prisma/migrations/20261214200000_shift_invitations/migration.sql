-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

-- CreateEnum
CREATE TYPE "NotificationKind" AS ENUM ('SHIFT_REMOVED');

-- AlterTable
ALTER TABLE "DraftRun" ADD COLUMN     "publishedAt" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "ShiftInvitation" (
    "id" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "volunteerId" TEXT NOT NULL,
    "invitedById" TEXT NOT NULL,
    "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMPTZ(3) NOT NULL,
    "respondedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ShiftInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "NotificationKind" NOT NULL,
    "shiftId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ShiftInvitation_volunteerId_createdAt_idx" ON "ShiftInvitation"("volunteerId", "createdAt");

-- CreateIndex
CREATE INDEX "ShiftInvitation_status_shiftId_idx" ON "ShiftInvitation"("status", "shiftId");

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");


-- One open invitation per volunteer and shift. Prisma can't express a partial index, so it lives here.
CREATE UNIQUE INDEX "ShiftInvitation_one_pending_per_shift_volunteer"
  ON "ShiftInvitation"("shiftId", "volunteerId") WHERE "status" = 'PENDING';
