-- CreateEnum
CREATE TYPE "OpportunityState" AS ENUM ('OPEN', 'LOST', 'WON');

-- CreateEnum
CREATE TYPE "OpportunityEventKind" AS ENUM ('WEB', 'INBOUND_EMAIL', 'OUTBOUND_EMAIL', 'CONTACT', 'OWNER', 'STAGE', 'TASK', 'LOST', 'WON', 'VEHICLE');

-- CreateEnum
CREATE TYPE "OpportunityEmailStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DELIVERED', 'FAILED', 'UNCERTAIN');

-- CreateTable
CREATE TABLE "OpportunityStage" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "OpportunityStage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpportunityRouting" (
    "id" TEXT NOT NULL,
    "mode" VARCHAR(12) NOT NULL DEFAULT 'manual',
    "sellers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "paused" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastSellerId" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "OpportunityRouting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Opportunity" (
    "id" TEXT NOT NULL,
    "buyerName" VARCHAR(120) NOT NULL,
    "buyerEmail" VARCHAR(254) NOT NULL,
    "subject" VARCHAR(120) NOT NULL,
    "vehicleId" TEXT,
    "vehicleLabel" TEXT,
    "ownerId" TEXT,
    "stageId" TEXT NOT NULL,
    "taskId" TEXT,
    "saleId" TEXT,
    "state" "OpportunityState" NOT NULL DEFAULT 'OPEN',
    "needsReply" BOOLEAN NOT NULL DEFAULT true,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastActivity" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "Opportunity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpportunityEvent" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "actorId" TEXT,
    "kind" "OpportunityEventKind" NOT NULL,
    "senderName" VARCHAR(120),
    "subject" VARCHAR(254),
    "body" TEXT,
    "source" VARCHAR(300),
    "requestKey" VARCHAR(64),
    "providerId" VARCHAR(100),
    "internetId" VARCHAR(500),
    "emailStatus" "OpportunityEmailStatus",
    "statusAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpportunityEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OpportunityStage_position_idx" ON "OpportunityStage"("position");

-- CreateIndex
CREATE UNIQUE INDEX "Opportunity_taskId_key" ON "Opportunity"("taskId");

-- CreateIndex
CREATE UNIQUE INDEX "Opportunity_saleId_key" ON "Opportunity"("saleId");

-- CreateIndex
CREATE INDEX "Opportunity_state_needsReply_lastActivity_idx" ON "Opportunity"("state", "needsReply", "lastActivity");

-- CreateIndex
CREATE INDEX "Opportunity_ownerId_state_idx" ON "Opportunity"("ownerId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "OpportunityEvent_requestKey_key" ON "OpportunityEvent"("requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "OpportunityEvent_providerId_key" ON "OpportunityEvent"("providerId");

-- CreateIndex
CREATE INDEX "OpportunityEvent_opportunityId_createdAt_id_idx" ON "OpportunityEvent"("opportunityId", "createdAt", "id");

-- AddForeignKey
ALTER TABLE "Opportunity" ADD CONSTRAINT "Opportunity_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Opportunity" ADD CONSTRAINT "Opportunity_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "OpportunityStage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Opportunity" ADD CONSTRAINT "Opportunity_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Opportunity" ADD CONSTRAINT "Opportunity_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Opportunity" ADD CONSTRAINT "Opportunity_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpportunityEvent" ADD CONSTRAINT "OpportunityEvent_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "Opportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpportunityEvent" ADD CONSTRAINT "OpportunityEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Only one open opportunity for a validated listing and exact buyer address.
CREATE UNIQUE INDEX "Opportunity_open_buyer_vehicle_key"
  ON "Opportunity" ("vehicleId", "buyerEmail")
  WHERE "state" = 'OPEN' AND "vehicleId" IS NOT NULL;

INSERT INTO "OpportunityStage" ("id", "name", "position") VALUES
  ('novo', 'Novo pedido', 0),
  ('contacto', 'Em contacto', 1),
  ('proposta', 'Proposta / visita', 2);
INSERT INTO "OpportunityRouting" ("id") VALUES ('team');

ALTER TABLE "OpportunityStage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OpportunityRouting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Opportunity" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OpportunityEvent" ENABLE ROW LEVEL SECURITY;
