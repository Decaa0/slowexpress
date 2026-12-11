-- Sprint 2 issue 2.2: F-17 member promotion (data definitions from contract v1.0)
ALTER TABLE "Shop" ADD COLUMN     "memberDiscountPercent" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN     "promotionCents" INTEGER NOT NULL DEFAULT 0;
