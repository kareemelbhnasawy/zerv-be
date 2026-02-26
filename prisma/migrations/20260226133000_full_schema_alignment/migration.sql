-- Bring migration history in sync with prisma/schema.prisma.
-- This migration is intentionally idempotent for environments that were previously synced via db push.

-- Enums
DO $$ BEGIN
  CREATE TYPE "AssetSubType" AS ENUM ('ROOM', 'EQUIPMENT');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "BookingMode" AS ENUM ('STATIC', 'DYNAMIC');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PAID', 'REFUNDED', 'PARTIALLY_PAID');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'BookingStatus' AND e.enumlabel = 'NEEDS_CONFIRMATION'
  ) THEN
    ALTER TYPE "BookingStatus" ADD VALUE 'NEEDS_CONFIRMATION';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'BookingStatus' AND e.enumlabel = 'ATTENDED'
  ) THEN
    ALTER TYPE "BookingStatus" ADD VALUE 'ATTENDED';
  END IF;
END $$;

-- Booking
ALTER TABLE "Booking"
  ADD COLUMN IF NOT EXISTS "assetId" TEXT,
  ADD COLUMN IF NOT EXISTS "bookedBy" TEXT,
  ADD COLUMN IF NOT EXISTS "businessNotes" TEXT,
  ADD COLUMN IF NOT EXISTS "customerEmail" TEXT,
  ADD COLUMN IF NOT EXISTS "customerName" TEXT,
  ADD COLUMN IF NOT EXISTS "customerPhone" TEXT,
  ADD COLUMN IF NOT EXISTS "isRequested" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "isStarred" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "paymentReference" TEXT,
  ADD COLUMN IF NOT EXISTS "sessionId" TEXT;

UPDATE "Booking" SET "bookedBy" = COALESCE("bookedBy", 'client');
UPDATE "Booking" SET "isRequested" = COALESCE("isRequested", false);
UPDATE "Booking" SET "isStarred" = COALESCE("isStarred", false);

ALTER TABLE "Booking"
  ALTER COLUMN "bookedBy" SET DEFAULT 'client',
  ALTER COLUMN "bookedBy" SET NOT NULL,
  ALTER COLUMN "isRequested" SET DEFAULT false,
  ALTER COLUMN "isRequested" SET NOT NULL,
  ALTER COLUMN "isStarred" SET DEFAULT false,
  ALTER COLUMN "isStarred" SET NOT NULL,
  ALTER COLUMN "userId" DROP NOT NULL;

DO $$
DECLARE
  current_type TEXT;
BEGIN
  SELECT c.udt_name
  INTO current_type
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = 'Booking'
    AND c.column_name = 'paymentStatus';

  IF current_type IS NULL THEN
    ALTER TABLE "Booking"
      ADD COLUMN "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'UNPAID';
  ELSIF current_type <> 'PaymentStatus' THEN
    ALTER TABLE "Booking"
      ADD COLUMN IF NOT EXISTS "paymentStatus_tmp" "PaymentStatus";

    UPDATE "Booking"
    SET "paymentStatus_tmp" =
      CASE UPPER(COALESCE("paymentStatus"::TEXT, 'UNPAID'))
        WHEN 'PAID' THEN 'PAID'::"PaymentStatus"
        WHEN 'REFUNDED' THEN 'REFUNDED'::"PaymentStatus"
        WHEN 'PARTIALLY_PAID' THEN 'PARTIALLY_PAID'::"PaymentStatus"
        ELSE 'UNPAID'::"PaymentStatus"
      END;

    UPDATE "Booking"
    SET "paymentStatus_tmp" = 'UNPAID'
    WHERE "paymentStatus_tmp" IS NULL;

    ALTER TABLE "Booking"
      ALTER COLUMN "paymentStatus_tmp" SET DEFAULT 'UNPAID',
      ALTER COLUMN "paymentStatus_tmp" SET NOT NULL;

    ALTER TABLE "Booking" DROP COLUMN "paymentStatus";
    ALTER TABLE "Booking" RENAME COLUMN "paymentStatus_tmp" TO "paymentStatus";
  ELSE
    UPDATE "Booking"
    SET "paymentStatus" = 'UNPAID'
    WHERE "paymentStatus" IS NULL;

    ALTER TABLE "Booking"
      ALTER COLUMN "paymentStatus" SET DEFAULT 'UNPAID',
      ALTER COLUMN "paymentStatus" SET NOT NULL;
  END IF;
END $$;

-- Branch
ALTER TABLE "Branch"
  ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION;

-- Business and change requests
ALTER TABLE "Business"
  ADD COLUMN IF NOT EXISTS "coverImage" TEXT,
  ADD COLUMN IF NOT EXISTS "language" TEXT,
  ADD COLUMN IF NOT EXISTS "phone" TEXT,
  ADD COLUMN IF NOT EXISTS "slug" TEXT,
  ADD COLUMN IF NOT EXISTS "timezone" TEXT,
  ADD COLUMN IF NOT EXISTS "website" TEXT;

UPDATE "Business" SET "language" = COALESCE("language", 'en');
UPDATE "Business" SET "timezone" = COALESCE("timezone", 'Africa/Cairo');
ALTER TABLE "Business"
  ALTER COLUMN "language" SET DEFAULT 'en',
  ALTER COLUMN "timezone" SET DEFAULT 'Africa/Cairo';

ALTER TABLE "BusinessChangeRequest"
  ADD COLUMN IF NOT EXISTS "coverImage" TEXT,
  ADD COLUMN IF NOT EXISTS "language" TEXT,
  ADD COLUMN IF NOT EXISTS "phone" TEXT,
  ADD COLUMN IF NOT EXISTS "slug" TEXT,
  ADD COLUMN IF NOT EXISTS "timezone" TEXT,
  ADD COLUMN IF NOT EXISTS "website" TEXT;

-- Category
ALTER TABLE "Category"
  ADD COLUMN IF NOT EXISTS "icon" TEXT,
  ADD COLUMN IF NOT EXISTS "slug" TEXT;

ALTER TABLE "Category"
  ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- Resource
ALTER TABLE "Resource"
  ADD COLUMN IF NOT EXISTS "bookingMode" "BookingMode",
  ADD COLUMN IF NOT EXISTS "bookingModeEffectiveDate" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "pendingBookingMode" "BookingMode",
  ADD COLUMN IF NOT EXISTS "subType" "AssetSubType",
  ADD COLUMN IF NOT EXISTS "title" TEXT;

UPDATE "Resource" SET "bookingMode" = COALESCE("bookingMode", 'DYNAMIC');
UPDATE "Resource" SET "isActive" = COALESCE("isActive", true);

ALTER TABLE "Resource"
  ALTER COLUMN "bookingMode" SET DEFAULT 'DYNAMIC',
  ALTER COLUMN "bookingMode" SET NOT NULL,
  ALTER COLUMN "isActive" SET DEFAULT true,
  ALTER COLUMN "isActive" SET NOT NULL;

-- Review
ALTER TABLE "Review"
  ADD COLUMN IF NOT EXISTS "flagReason" TEXT,
  ADD COLUMN IF NOT EXISTS "serviceId" TEXT,
  ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3);

UPDATE "Review" SET "updatedAt" = COALESCE("updatedAt", CURRENT_TIMESTAMP);
ALTER TABLE "Review"
  ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP,
  ALTER COLUMN "updatedAt" SET NOT NULL;

-- Missing tables
CREATE TABLE IF NOT EXISTS "ServiceResourceRequirement" (
  "id" TEXT NOT NULL,
  "serviceId" TEXT NOT NULL,
  "subType" "AssetSubType" NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ServiceResourceRequirement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "BusinessSettings" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "bookingPolicies" JSONB,
  "paymentSettings" JSONB,
  "notificationSettings" JSONB,
  "schedulingSettings" JSONB,
  "customerSettings" JSONB,
  "calendarSettings" JSONB,
  "brandingSettings" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BusinessSettings_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE UNIQUE INDEX IF NOT EXISTS "ServiceResourceRequirement_serviceId_subType_key"
  ON "ServiceResourceRequirement"("serviceId", "subType");

CREATE UNIQUE INDEX IF NOT EXISTS "BusinessSettings_businessId_key"
  ON "BusinessSettings"("businessId");

CREATE UNIQUE INDEX IF NOT EXISTS "Business_slug_key"
  ON "Business"("slug");

CREATE UNIQUE INDEX IF NOT EXISTS "Category_slug_key"
  ON "Category"("slug");

-- FKs
DO $$ BEGIN
  ALTER TABLE "ServiceResourceRequirement"
    ADD CONSTRAINT "ServiceResourceRequirement_serviceId_fkey"
    FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "Booking"
    ADD CONSTRAINT "Booking_assetId_fkey"
    FOREIGN KEY ("assetId") REFERENCES "Resource"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "Booking"
    ADD CONSTRAINT "Booking_sessionId_fkey"
    FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "Review"
    ADD CONSTRAINT "Review_serviceId_fkey"
    FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "BusinessSettings"
    ADD CONSTRAINT "BusinessSettings_businessId_fkey"
    FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Align waitlist index name with Prisma expectation
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class WHERE relname = 'WaitlistEntry_businessId_branchId_serviceId_slotStart_status_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_class WHERE relname = 'WaitlistEntry_businessId_branchId_serviceId_slotStart_statu_idx'
  ) THEN
    ALTER INDEX "WaitlistEntry_businessId_branchId_serviceId_slotStart_status_id"
      RENAME TO "WaitlistEntry_businessId_branchId_serviceId_slotStart_statu_idx";
  END IF;
END $$;
