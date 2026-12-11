import { Router } from "express";
import { prisma } from "../db";
import { ApiError } from "../errors";
import { requireAuth, requireOperator } from "../middleware/auth";
import { validPercent } from "../domain/promotion";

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
/** Sprint 2 F-17 (FR-18, BR-24): operator sets the member promotion of their own shop. Mounted at /api/shop. */
export const shopRouter = Router();
shopRouter.put("/promotion", requireAuth, requireOperator, async (req, res, next) => {
  try {
    const p = req.principal!;
    const b = req.body ?? {};
    if (Object.keys(b).some((k) => k !== "memberDiscountPercent") || !validPercent(b.memberDiscountPercent))
      throw new ApiError(400, "VALIDATION_ERROR", "memberDiscountPercent must be an integer 0..50");
    const shop = await prisma.shop.update({ where: { id: p.kind === "user" ? p.shopId! : "" }, data: { memberDiscountPercent: b.memberDiscountPercent } });
    res.json({ shop: { id: shop.id, name: shop.name }, memberDiscountPercent: shop.memberDiscountPercent });
  } catch (e) { next(e); }
});
