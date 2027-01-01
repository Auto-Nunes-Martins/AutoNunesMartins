-- A private note never counts as a reply or updates customer contact history.
ALTER TYPE "OpportunityEventKind" ADD VALUE IF NOT EXISTS 'NOTE';
