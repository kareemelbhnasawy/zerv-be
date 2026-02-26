-- AlterTable
ALTER TABLE "Branch"
  ADD COLUMN "email" TEXT,
  ADD COLUMN "city" TEXT,
  ADD COLUMN "country" TEXT,
  ADD COLUMN "formattedAddress" TEXT,
  ADD COLUMN "placeId" TEXT,
  ADD COLUMN "timezone" TEXT,
  ADD COLUMN "workingHours" JSONB,
  ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Service"
  ADD COLUMN "bookingInterval" INTEGER,
  ADD COLUMN "paddingTime" INTEGER,
  ADD COLUMN "processingTime" INTEGER,
  ADD COLUMN "parallelClients" INTEGER,
  ADD COLUMN "clientSettings" JSONB;

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "TimeOffApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "StaffTimeOff" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "staffId" TEXT NOT NULL,
  "startTime" TIMESTAMP(3) NOT NULL,
  "endTime" TIMESTAMP(3) NOT NULL,
  "allDay" BOOLEAN NOT NULL DEFAULT false,
  "reason" TEXT,
  "note" TEXT,
  "approvalStatus" "TimeOffApprovalStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "StaffTimeOff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "TimeReservation" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "startTime" TIMESTAMP(3) NOT NULL,
  "endTime" TIMESTAMP(3) NOT NULL,
  "staffIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "roomIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "reason" TEXT,
  "note" TEXT,
  "rejectOverlaps" BOOLEAN NOT NULL DEFAULT true,
  "createdByAdminId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "TimeReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ServiceAddon" (
  "id" TEXT NOT NULL,
  "serviceId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "price" DOUBLE PRECISION NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ServiceAddon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "BookingAddon" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "addonId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "unitPrice" DOUBLE PRECISION NOT NULL,
  "totalPrice" DOUBLE PRECISION NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "BookingAddon_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "StaffTimeOff_businessId_branchId_staffId_startTime_endTime_idx"
  ON "StaffTimeOff"("businessId", "branchId", "staffId", "startTime", "endTime");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "TimeReservation_businessId_branchId_startTime_endTime_idx"
  ON "TimeReservation"("businessId", "branchId", "startTime", "endTime");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ServiceAddon_serviceId_isActive_idx"
  ON "ServiceAddon"("serviceId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "BookingAddon_bookingId_addonId_key"
  ON "BookingAddon"("bookingId", "addonId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "BookingAddon_addonId_idx"
  ON "BookingAddon"("addonId");

-- AddForeignKey
ALTER TABLE "StaffTimeOff"
  ADD CONSTRAINT "StaffTimeOff_businessId_fkey"
  FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffTimeOff"
  ADD CONSTRAINT "StaffTimeOff_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffTimeOff"
  ADD CONSTRAINT "StaffTimeOff_staffId_fkey"
  FOREIGN KEY ("staffId") REFERENCES "Resource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeReservation"
  ADD CONSTRAINT "TimeReservation_businessId_fkey"
  FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeReservation"
  ADD CONSTRAINT "TimeReservation_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeReservation"
  ADD CONSTRAINT "TimeReservation_createdByAdminId_fkey"
  FOREIGN KEY ("createdByAdminId") REFERENCES "Admin"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceAddon"
  ADD CONSTRAINT "ServiceAddon_serviceId_fkey"
  FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingAddon"
  ADD CONSTRAINT "BookingAddon_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingAddon"
  ADD CONSTRAINT "BookingAddon_addonId_fkey"
  FOREIGN KEY ("addonId") REFERENCES "ServiceAddon"("id") ON DELETE CASCADE ON UPDATE CASCADE;
