-- A time is optional. Every existing deadline stays a calendar day.
-- Keep it separate so a client using the previous Task projection still works.
CREATE TABLE "TaskAppointment" (
    "taskId" TEXT PRIMARY KEY REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "localTime" VARCHAR(5) NOT NULL,
    CONSTRAINT "TaskAppointment_localTime_check"
      CHECK ("localTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
);
