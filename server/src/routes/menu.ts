import { Router } from "express";
import { prisma } from "../db";
import { ApiError } from "../errors";
import { requireAuth, requireCustomer, requireOperator } from "../middleware/auth";
import { validateMenuBody } from "../domain/menuRules";

export const menuRouter = Router();

/** Shop for the request: a guest's table, or ?tableCode= for members; operators see their own shop. */
export async function resolveShopAndTable(req: import("express").Request, tableCode?: string | null) {
  const p = req.principal!;
  if (p.kind === "guest") return { shopId: p.shopId, tableId: p.tableId };
  if (p.role === "OPERATOR") return { shopId: p.shopId!, tableId: null };
  const t = tableCode ? await prisma.diningTable.findUnique({ where: { code: tableCode } }) : null;
  if (!t || !t.active) throw new ApiError(404, "NOT_FOUND", "Table not found");
  return { shopId: t.shopId, tableId: t.id };
}

menuRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const { shopId } = await resolveShopAndTable(req, typeof req.query.tableCode === "string" ? req.query.tableCode : null);
    const shop = await prisma.shop.findUniqueOrThrow({ where: { id: shopId } });
    const items = await prisma.menuItem.findMany({ where: { shopId, available: true }, orderBy: [{ category: "asc" }, { name: "asc" }] });
    const toppings = await prisma.topping.findMany({ where: { shopId, available: true }, orderBy: { name: "asc" } });
    const cats = new Map<string, unknown[]>();
    for (const i of items) { if (!cats.has(i.category)) cats.set(i.category, []); cats.get(i.category)!.push({ id: i.id, name: i.name, priceCents: i.priceCents, imageKey: i.imageKey }); }
    res.json({
      shop: { id: shop.id, name: shop.name },
      memberDiscountPercent: shop.memberDiscountPercent,
      categories: [...cats].map(([name, items]) => ({ name, items })),
      toppings: toppings.map((t) => ({ id: t.id, name: t.name, priceCents: t.priceCents, imageKey: t.imageKey })),
    });
  } catch (e) { next(e); }
});

/* Sprint 2 F-10 (FR-12, BR-23): operator menu management, own shop only. Orders keep copied names/prices (BR-06/BR-15). */
const opShop = (req: import("express").Request) => { const p = req.principal!; return p.kind === "user" ? p.shopId! : ""; };
const drinkOut = (i: { id: string; name: string; category: string; priceCents: number; imageKey: string; available: boolean }) =>
  ({ id: i.id, name: i.name, category: i.category, priceCents: i.priceCents, imageKey: i.imageKey, available: i.available });
const toppingOut = (t: { id: string; name: string; priceCents: number; imageKey: string; available: boolean }) =>
  ({ id: t.id, name: t.name, priceCents: t.priceCents, imageKey: t.imageKey, available: t.available });
const dup = () => new ApiError(409, "DUPLICATE_NAME", "That name is already used in this shop");
const slug = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "drink";

menuRouter.get("/manage", requireAuth, requireOperator, async (req, res, next) => {
  try {
    const shopId = opShop(req);
    const [items, toppings] = await Promise.all([
      prisma.menuItem.findMany({ where: { shopId }, orderBy: [{ category: "asc" }, { name: "asc" }] }),
      prisma.topping.findMany({ where: { shopId }, orderBy: { name: "asc" } }),
    ]);
    res.json({ items: items.map(drinkOut), toppings: toppings.map(toppingOut) });
  } catch (e) { next(e); }
});

for (const kind of ["drink", "topping"] as const) {
  const base = kind === "drink" ? "/items" : "/toppings";
  const model = () => (kind === "drink" ? prisma.menuItem : prisma.topping) as unknown as {
    findFirst: (a: object) => Promise<{ id: string } | null>; create: (a: object) => Promise<never>; update: (a: object) => Promise<never>;
  };
  const out = kind === "drink" ? drinkOut : toppingOut;
  menuRouter.post(base, requireAuth, requireOperator, async (req, res, next) => {
    try {
      const shopId = opShop(req);
      const v = validateMenuBody(req.body, kind, true);
      if (!v.ok) throw new ApiError(400, "VALIDATION_ERROR", v.error);
      if (await model().findFirst({ where: { shopId, name: { equals: v.value.name, mode: "insensitive" } } })) throw dup();
      const row = await model().create({ data: { shopId, imageKey: slug(v.value.name!), available: true, ...v.value } });
      res.status(201).json(out(row));
    } catch (e) { next(e); }
  });
  menuRouter.patch(`${base}/:id`, requireAuth, requireOperator, async (req, res, next) => {
    try {
      const shopId = opShop(req);
      const own = await model().findFirst({ where: { id: req.params.id, shopId } });
      if (!own) throw new ApiError(404, "NOT_FOUND", "Menu entry not found");
      const v = validateMenuBody(req.body, kind, false);
      if (!v.ok) throw new ApiError(400, "VALIDATION_ERROR", v.error);
      if (v.value.name && await model().findFirst({ where: { shopId, id: { not: own.id }, name: { equals: v.value.name, mode: "insensitive" } } })) throw dup();
      res.json(out(await model().update({ where: { id: own.id }, data: v.value })));
    } catch (e) { next(e); }
  });
}
export { requireCustomer };