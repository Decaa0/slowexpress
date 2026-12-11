import { Router } from "express";
import { prisma } from "../db";
import { ApiError } from "../errors";
import { requireAuth, requireOperator } from "../middleware/auth";
import { bangkokRange, topItems } from "../domain/report";

export const reportsRouter = Router();

/** Sprint 3 F-12 (FR-14, BR-25): daily sales summary for the operator's own shop. */
reportsRouter.get("/daily", requireAuth, requireOperator, async (req, res, next) => {
  try {
    const p = req.principal!;
    const range = bangkokRange(req.query.date);
    if (!range) throw new ApiError(400, "VALIDATION_ERROR", "date must be a real day as YYYY-MM-DD");
    const orders = await prisma.order.findMany({
      where: { shopId: p.kind === "user" ? p.shopId! : "", createdAt: { gte: range[0], lt: range[1] }, status: { notIn: ["REJECTED", "CANCELLED"] } },
      select: { totalCents: true, paymentStatus: true, items: { select: { itemName: true, quantity: true } } },
    });
    const paid = orders.filter((o) => o.paymentStatus === "PAID");
    res.json({
      date: req.query.date, ordersCount: orders.length, paidOrders: paid.length,
      paidRevenueCents: paid.reduce((s, o) => s + o.totalCents, 0), topItems: topItems(orders.flatMap((o) => o.items)),
    });
  } catch (e) { next(e); }
});
