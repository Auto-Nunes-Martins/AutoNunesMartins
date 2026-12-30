CREATE TABLE "NewsletterSubscription" (
  "email" VARCHAR(254) PRIMARY KEY,
  "confirmedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "consentVersion" VARCHAR(40) NOT NULL
);
CREATE TABLE "NewsletterChallenge" (
  "key" VARCHAR(64) PRIMARY KEY,
  "digest" VARCHAR(64) NOT NULL,
  "remaining" INTEGER NOT NULL CHECK ("remaining" BETWEEN 0 AND 5),
  "expiresAt" TIMESTAMPTZ NOT NULL
);
CREATE INDEX "NewsletterChallenge_expiresAt_idx" ON "NewsletterChallenge" ("expiresAt");
ALTER TABLE "NewsletterSubscription" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "NewsletterChallenge" ENABLE ROW LEVEL SECURITY;
