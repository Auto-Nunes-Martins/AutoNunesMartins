ALTER TABLE "Task" ADD COLUMN "vehicleId" TEXT REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Task_vehicleId_idx" ON "Task"("vehicleId");
