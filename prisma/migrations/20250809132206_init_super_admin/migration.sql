/*
  Warnings:

  - Added the required column `name` to the `SuperAdmin` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "public"."SuperAdmin" ADD COLUMN     "name" TEXT NOT NULL;
