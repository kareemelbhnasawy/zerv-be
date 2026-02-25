-- AlterTable
ALTER TABLE "Service"
ADD COLUMN     "taxRate" TEXT,
ADD COLUMN     "customTaxRate" DOUBLE PRECISION,
ADD COLUMN     "depositPercentage" DOUBLE PRECISION,
ADD COLUMN     "variants" JSONB;
