-- Additive authentication change; tenant tables and policies are unchanged.
CREATE TABLE "RegistrationFlow" (
  "id" UUID NOT NULL,
  "userId" UUID,
  "requestedEmail" VARCHAR(254) NOT NULL,
  "cookieHash" VARCHAR(64) NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "verifiedAt" TIMESTAMPTZ(3),
  "claimedAt" TIMESTAMPTZ(3),
  "cancelledAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "RegistrationFlow_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RegistrationFlow_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "RegistrationFlow_cookieHash_key" ON "RegistrationFlow"("cookieHash");
CREATE UNIQUE INDEX "RegistrationFlow_id_userId_key" ON "RegistrationFlow"("id", "userId");
CREATE INDEX "RegistrationFlow_userId_expiresAt_idx" ON "RegistrationFlow"("userId", "expiresAt");
CREATE INDEX "RegistrationFlow_expiresAt_idx" ON "RegistrationFlow"("expiresAt");
ALTER TABLE "UserToken" ADD COLUMN "registrationFlowId" UUID;
CREATE INDEX "UserToken_registrationFlowId_userId_idx" ON "UserToken"("registrationFlowId", "userId");
ALTER TABLE "UserToken" ADD CONSTRAINT "UserToken_registrationFlowId_userId_fkey"
  FOREIGN KEY ("registrationFlowId", "userId") REFERENCES "RegistrationFlow"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;
GRANT SELECT, INSERT, UPDATE, DELETE ON "RegistrationFlow" TO xelen_app;
