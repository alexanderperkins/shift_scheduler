-- CreateTable
CREATE TABLE "DraftRun" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "inputTokens" INTEGER NOT NULL,
    "outputTokens" INTEGER NOT NULL,
    "accepted" JSONB NOT NULL,
    "rejected" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DraftRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DraftRun_eventId_createdAt_idx" ON "DraftRun"("eventId", "createdAt");

-- AddForeignKey
ALTER TABLE "DraftRun" ADD CONSTRAINT "DraftRun_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

