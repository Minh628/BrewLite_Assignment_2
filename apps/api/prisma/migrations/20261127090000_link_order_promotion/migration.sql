-- AlterTable: Order trỏ tới Promotion bằng khóa ngoại
ALTER TABLE "Order" ADD COLUMN "promotionId" INTEGER;

-- Backfill: gắn promotionId cho các đơn cũ dựa trên promoCode đã lưu
UPDATE "Order" o
SET "promotionId" = p."id"
FROM "Promotion" p
WHERE o."promoCode" IS NOT NULL
  AND UPPER(o."promoCode") = p."code";

-- CreateIndex
CREATE INDEX "Order_promotionId_idx" ON "Order"("promotionId");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_promotionId_fkey" FOREIGN KEY ("promotionId") REFERENCES "Promotion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
