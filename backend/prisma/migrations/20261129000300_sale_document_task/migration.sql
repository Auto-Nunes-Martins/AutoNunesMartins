ALTER TABLE "Sale" ADD COLUMN "documentTaskId" TEXT REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX "Sale_documentTaskId_key" ON "Sale"("documentTaskId");
