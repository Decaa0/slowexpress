-- Sprint 3: F-19 sweetness per line (BR-28); F-13 needs the order's own promotion percent to recalculate (BR-27)
ALTER TABLE "OrderItem" ADD COLUMN     "sweetness" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0;
-- lines are listed in the order the customer added them
ALTER TABLE "Order" ADD COLUMN     "promotionPercent" INTEGER NOT NULL DEFAULT 0;