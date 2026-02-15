-- DropForeignKey
ALTER TABLE "public"."Admin" DROP CONSTRAINT "Admin_businessId_fkey";

-- AlterTable
ALTER TABLE "public"."Admin" ALTER COLUMN "businessId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "public"."Admin" ADD CONSTRAINT "Admin_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "public"."Business"("id") ON DELETE SET NULL ON UPDATE CASCADE;
