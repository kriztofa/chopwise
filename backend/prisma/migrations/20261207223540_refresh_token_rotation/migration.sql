-- DropIndex
DROP INDEX "products_name_trgm";

-- DropIndex
DROP INDEX "restaurants_name_trgm";

-- AlterTable
ALTER TABLE "refresh_tokens" ADD COLUMN     "rotated" BOOLEAN NOT NULL DEFAULT false;
