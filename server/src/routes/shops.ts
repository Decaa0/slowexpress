import { Router } from "express";
import { prisma } from "../db";
import { ApiError } from "../errors";

export const shopsRouter = Router();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Sprint 2 F-18 (FR-20, BR-20): public ready board. Only call name, table label and served time leave the server. */
shopsRouter.get("/:shopId/ready", async (req, res, next) => {
  try {
    const shop = UUID.test(req.params.shopId) ? await prisma.shop.findUnique({ where: { id: req.params.shopId } }) : null;
    if (!shop) throw new ApiError(404, "NOT_FOUND", "Shop not found");
    const rows = await prisma.order.findMany({
      where: { shopId: shop.id, status: "SERVED", servedAt: { gte: new Date(Date.now() - 30 * 60_000) } },
      select: { callName: true, servedAt: true, table: { select: { label: true } } },
      orderBy: { servedAt: "desc" }, take: 20,
    });
    res.json({ shop: { id: shop.id, name: shop.name }, ready: rows.map((r) => ({ callName: r.callName, tableLabel: r.table.label, servedAt: r.servedAt })) });
  } catch (e) { next(e); }
});
