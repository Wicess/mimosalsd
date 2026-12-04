-- Saved product announcements, sent to every push subscriber on demand.
CREATE TABLE "PushAnnouncement" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "productSlug" TEXT,
    "imageUrl" TEXT,
    "timesSent" INTEGER NOT NULL DEFAULT 0,
    "lastSentAt" TIMESTAMP(3),
    "lastRecipients" INTEGER NOT NULL DEFAULT 0,
    "lastDelivered" INTEGER NOT NULL DEFAULT 0,
    "clickCount" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PushAnnouncement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PushAnnouncement_createdAt_idx" ON "PushAnnouncement"("createdAt");

-- Product cards in email blasts.
ALTER TABLE "EmailCampaign" ADD COLUMN "productSlugs" TEXT[] DEFAULT ARRAY[]::TEXT[];
