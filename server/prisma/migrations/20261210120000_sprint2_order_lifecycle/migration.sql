-- Sprint 2 issue 2.1: F-07 kitchen, F-08 payment, F-09 cancel timestamps
ALTER TABLE "Order" ADD COLUMN     "preparingAt" TIMESTAMP(3),
ADD COLUMN     "servedAt" TIMESTAMP(3),
ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "cancelledAt" TIMESTAMP(3);
