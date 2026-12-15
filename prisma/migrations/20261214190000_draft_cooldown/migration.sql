-- CreateTable
CREATE TABLE "DraftCooldown" (
    "eventId" TEXT NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DraftCooldown_pkey" PRIMARY KEY ("eventId")
);
