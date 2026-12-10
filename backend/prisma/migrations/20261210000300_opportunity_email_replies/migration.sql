ALTER TABLE "OpportunityEvent"
    ADD COLUMN "internetReferences" VARCHAR(900),
    ADD COLUMN "replyToEventId" TEXT,
    ADD COLUMN "emailAttachments" JSONB;

CREATE INDEX "OpportunityEvent_replyToEventId_idx" ON "OpportunityEvent"("replyToEventId");

ALTER TABLE "OpportunityEvent"
    ADD CONSTRAINT "OpportunityEvent_replyToEventId_fkey"
    FOREIGN KEY ("replyToEventId") REFERENCES "OpportunityEvent"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
