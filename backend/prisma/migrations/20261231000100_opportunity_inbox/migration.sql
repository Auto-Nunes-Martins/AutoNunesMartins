ALTER TYPE "OpportunityEventKind" ADD VALUE 'CUSTOMER';
ALTER TYPE "OpportunityEventKind" ADD VALUE 'THREAD';

-- AlterTable
ALTER TABLE "Opportunity" ADD COLUMN "customerId" TEXT,
ADD COLUMN "origin" VARCHAR(12) NOT NULL DEFAULT 'WEBSITE';

-- AlterTable
ALTER TABLE "OpportunityEvent" ADD COLUMN "inboxId" TEXT,
ADD COLUMN "mailDigest" VARCHAR(64),
ADD COLUMN "messageId" TEXT,
ADD COLUMN "threadRef" TEXT;

-- CreateTable
CREATE TABLE "OpportunityThread" (
    "id" TEXT NOT NULL,
    "inboxId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "opportunityId" TEXT,
    "sender" VARCHAR(254) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "subject" VARCHAR(254) NOT NULL,
    "messageCount" INTEGER NOT NULL,
    "hasFiles" BOOLEAN NOT NULL DEFAULT false,
    "lastInboundId" TEXT,
    "lastActivity" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "revision" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "OpportunityThread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpportunityMailbox" (
    "inboxId" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3),
    "cursor" TEXT,
    "highWater" TIMESTAMP(3),
    "scanStartedAt" TIMESTAMP(3),
    "lastLookupId" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "leaseId" TEXT,
    "failedAt" TIMESTAMP(3),

    CONSTRAINT "OpportunityMailbox_pkey" PRIMARY KEY ("inboxId")
);

-- CreateIndex
CREATE INDEX "OpportunityThread_inboxId_opportunityId_archivedAt_lastActi_idx" ON "OpportunityThread"("inboxId", "opportunityId", "archivedAt", "lastActivity");

-- CreateIndex
CREATE UNIQUE INDEX "OpportunityThread_inboxId_threadId_key" ON "OpportunityThread"("inboxId", "threadId");

-- CreateIndex
CREATE INDEX "Opportunity_customerId_lastActivity_idx" ON "Opportunity"("customerId", "lastActivity");

-- CreateIndex
CREATE INDEX "Opportunity_buyerEmail_lastActivity_idx" ON "Opportunity"("buyerEmail", "lastActivity");

-- CreateIndex
CREATE INDEX "OpportunityEvent_inboxId_threadRef_idx" ON "OpportunityEvent"("inboxId", "threadRef");

-- CreateIndex
CREATE UNIQUE INDEX "OpportunityEvent_threadRef_messageId_key" ON "OpportunityEvent"("threadRef", "messageId");

-- AddForeignKey
ALTER TABLE "Opportunity" ADD CONSTRAINT "Opportunity_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpportunityThread" ADD CONSTRAINT "OpportunityThread_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "Opportunity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpportunityEvent" ADD CONSTRAINT "OpportunityEvent_threadRef_fkey" FOREIGN KEY ("threadRef") REFERENCES "OpportunityThread"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "OpportunityThread"
  ADD CONSTRAINT "OpportunityThread_not_archived_when_linked"
  CHECK ("opportunityId" IS NULL OR "archivedAt" IS NULL);
ALTER TABLE "OpportunityEvent"
  ADD CONSTRAINT "OpportunityEvent_external_content"
  CHECK ("inboxId" IS NULL OR ("body" IS NULL AND "emailAttachments" IS NULL));
ALTER TABLE "OpportunityThread" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OpportunityMailbox" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "OpportunityThread", "OpportunityMailbox" FROM PUBLIC;
DO $$
DECLARE client_role text;
BEGIN
  FOREACH client_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname=client_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE "OpportunityThread", "OpportunityMailbox" FROM %I', client_role);
    END IF;
  END LOOP;
END $$;
