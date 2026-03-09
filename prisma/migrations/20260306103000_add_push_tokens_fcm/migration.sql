-- Add push token infrastructure for FCM cancellation notifications.
-- This migration is additive and idempotent.

DO $$ BEGIN
  CREATE TYPE "PushPlatform" AS ENUM ('WEB', 'IOS', 'ANDROID');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "PushProvider" AS ENUM ('FCM');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "PushToken" (
  "id" TEXT NOT NULL,
  "token" TEXT NOT NULL,
  "platform" "PushPlatform" NOT NULL,
  "provider" "PushProvider" NOT NULL DEFAULT 'FCM',
  "userId" TEXT,
  "adminUserId" TEXT,
  "businessId" TEXT,
  "deviceId" TEXT,
  "appVersion" TEXT,
  "locale" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "failureCount" INTEGER NOT NULL DEFAULT 0,
  "lastSeenAt" TIMESTAMP(3) NOT NULL,
  "lastSentAt" TIMESTAMP(3),
  "invalidatedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PushToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PushToken_token_key"
  ON "PushToken"("token");

CREATE INDEX IF NOT EXISTS "PushToken_userId_isActive_idx"
  ON "PushToken"("userId", "isActive");

CREATE INDEX IF NOT EXISTS "PushToken_adminUserId_isActive_idx"
  ON "PushToken"("adminUserId", "isActive");

CREATE INDEX IF NOT EXISTS "PushToken_businessId_isActive_idx"
  ON "PushToken"("businessId", "isActive");

DO $$ BEGIN
  ALTER TABLE "PushToken"
    ADD CONSTRAINT "PushToken_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "PushToken"
    ADD CONSTRAINT "PushToken_adminUserId_fkey"
    FOREIGN KEY ("adminUserId") REFERENCES "Admin"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "PushToken"
    ADD CONSTRAINT "PushToken_businessId_fkey"
    FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'PushToken_owner_scope_check'
  ) THEN
    ALTER TABLE "PushToken"
      ADD CONSTRAINT "PushToken_owner_scope_check"
      CHECK (
        (
          "userId" IS NOT NULL
          AND "adminUserId" IS NULL
          AND "businessId" IS NULL
        )
        OR
        (
          "userId" IS NULL
          AND "adminUserId" IS NOT NULL
          AND "businessId" IS NOT NULL
        )
      );
  END IF;
END $$;
