import { prisma } from "../db";
import { ApiError } from "../errors";
import { LIMITS, lineTotal, validateOrderBody, type ParsedLine } from "../domain/orderRules";
import { calculateRewards } from "../domain/rewards";
import { applyPromotion } from "../domain/promotion";
import type { Principal } from "../middleware/auth";

export const orderInclude = {
  shop: true as const, table: true as const,
  items: {
    include: { menuItem: { select: { imageKey: true as const } }, toppings: { include: { topping: { select: { imageKey: true as const } } } } },
    orderBy: [{ position: "asc" as const }, { id: "asc" as const }],
  },
};

type OrderRow = Awaited<ReturnType<typeof prisma.order.findFirstOrThrow<{ include: typeof orderInclude }>>>;
export function present(o: OrderRow) {
  return {
    id: o.id, status: o.status, paymentStatus: o.paymentStatus, totalCents: o.totalCents, subtotalCents: o.subtotalCents,
    discountCents: o.discountCents, promotionCents: o.promotionCents, promotionPercent: o.promotionPercent, pointsRedeemed: o.pointsRedeemed, pointsEarned: o.pointsEarned, callName: o.callName,
    createdAt: o.createdAt, acceptedAt: o.acceptedAt, rejectedAt: o.rejectedAt, rejectionReason: o.rejectionReason,
    preparingAt: o.preparingAt, servedAt: o.servedAt, paidAt: o.paidAt, cancelledAt: o.cancelledAt,
    shop: { id: o.shop.id, name: o.shop.name }, table: { id: o.table.id, label: o.table.label },
    items: o.items.map((i) => ({
      id: i.id, imageKey: i.menuItem.imageKey, menuItemId: i.menuItemId, itemName: i.itemName, unitPriceCents: i.unitPriceCents, quantity: i.quantity, note: i.note, sweetness: i.sweetness,
      toppings: i.toppings.map((t) => ({ toppingId: t.toppingId, toppingName: t.toppingName, priceCents: t.priceCents, imageKey: t.topping.imageKey })),
      lineTotalCents: i.lineTotalCents,
    })),
  };
}

/** F-04 / F-13: load and check every line against the shop's menu (BR-02..BR-06, BR-14..BR-17), then price it on the server. */
async function priceLines(items: ParsedLine[], shopId: string) {
  const drinks = await prisma.menuItem.findMany({ where: { id: { in: items.map((i) => i.menuItemId) } } });
  const toppingIds = [...new Set(items.flatMap((i) => i.toppingIds))];
  const toppings = await prisma.topping.findMany({ where: { id: { in: toppingIds } } });
  const dById = new Map(drinks.map((d) => [d.id, d])); const tById = new Map(toppings.map((t) => [t.id, t]));
  for (const l of items) {
    const d = dById.get(l.menuItemId);
    if (!d) throw new ApiError(400, "VALIDATION_ERROR", "Unknown drink");
    if (d.shopId !== shopId) throw new ApiError(400, "WRONG_SHOP", "Drink does not belong to this shop");
    for (const id of l.toppingIds) {
      const t = tById.get(id);
      if (!t) throw new ApiError(400, "VALIDATION_ERROR", "Unknown topping");
      if (t.shopId !== shopId) throw new ApiError(400, "WRONG_SHOP", "Topping does not belong to this shop");
    }
  }
  for (const l of items) {
    if (!dById.get(l.menuItemId)!.available) throw new ApiError(400, "ITEM_UNAVAILABLE", `${dById.get(l.menuItemId)!.name} is not available`);
    for (const id of l.toppingIds) if (!tById.get(id)!.available) throw new ApiError(400, "ITEM_UNAVAILABLE", `${tById.get(id)!.name} is not available`);
  }
  return items.map((l) => {
    const d = dById.get(l.menuItemId)!; const ts = l.toppingIds.map((id) => tById.get(id)!);
    return { l, d, ts, total: lineTotal({ drinkPriceCents: d.priceCents, toppingPricesCents: ts.map((t) => t.priceCents), quantity: l.quantity }) };
  });
}
type Priced = Awaited<ReturnType<typeof priceLines>>;
const lineRows = (lines: Priced, start = 0) => lines.map(({ l, d, ts, total }, n) => ({
  position: start + n,
  menuItemId: d.id, itemName: d.name, unitPriceCents: d.priceCents, quantity: l.quantity,
  note: l.note, sweetness: l.sweetness, lineTotalCents: total,
  toppings: { create: ts.map((t) => ({ toppingId: t.id, toppingName: t.name, priceCents: t.priceCents })) },
}));

export async function placeOrder(p: Principal, body: unknown, shopId: string, tableId: string) {
  const v = validateOrderBody(body);
  if (!v.ok || !v.value) throw new ApiError(400, "VALIDATION_ERROR", v.error ?? "Invalid order");
  const { items, callName, redeemPoints } = v.value;
  if (redeemPoints && (p.kind !== "user" || p.role !== "MEMBER")) throw new ApiError(403, "FORBIDDEN", "Only signed-in members can redeem points");
  const lines = await priceLines(items, shopId);
  const subtotalCents = lines.reduce((s, x) => s + x.total, 0);
  const created = await prisma.$transaction(async (tx) => {
    const member = p.kind === "user" && p.role === "MEMBER" ? await tx.user.findUnique({ where: { id: p.id }, select: { points: true } }) : null;
    if (p.kind === "user" && p.role === "MEMBER" && !member) throw new ApiError(401, "UNAUTHENTICATED", "Member account not found");
    // BR-24: members get the shop promotion first (percent copied into the order), then points apply to what is left
    const shop = await tx.shop.findUniqueOrThrow({ where: { id: shopId }, select: { memberDiscountPercent: true } });
    const promotionPercent = member ? shop.memberDiscountPercent : 0;
    const promotionCents = applyPromotion(subtotalCents, promotionPercent);
    const rewards = member ? calculateRewards(subtotalCents - promotionCents, member.points, redeemPoints) : { discountCents: 0, pointsRedeemed: 0, pointsEarned: 0 };
    if (rewards.pointsRedeemed) {
      const debited = await tx.user.updateMany({ where: { id: p.id, points: { gte: rewards.pointsRedeemed } }, data: { points: { decrement: rewards.pointsRedeemed } } });
      if (debited.count !== 1) throw new ApiError(409, "POINTS_CHANGED", "Your points changed. Refresh and try again.");
    }
    const order = await tx.order.create({
      data: {
        shopId, tableId, callName, subtotalCents, discountCents: rewards.discountCents, pointsRedeemed: rewards.pointsRedeemed,
        pointsEarned: rewards.pointsEarned, promotionPercent, promotionCents, totalCents: subtotalCents - promotionCents - rewards.discountCents,
        memberId: p.kind === "user" ? p.id : null,
        guestSessionId: p.kind === "guest" ? p.id : null,
        items: { create: lineRows(lines) },
      }, include: orderInclude,
    });
    if (rewards.pointsEarned) await tx.user.update({ where: { id: p.id }, data: { points: { increment: rewards.pointsEarned } } });
    return order;
  });
  return present(created);
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
type OpenOrder = { id: string; memberId: string | null; promotionPercent: number; pointsRedeemed: number; pointsEarned: number };
/** BR-27 / BR-30: after lines change, recompute promotion (the order's own percent) and points in the same transaction. */
async function recalc(tx: Tx, o: OpenOrder, subtotalCents: number) {
  const promotionCents = applyPromotion(subtotalCents, o.promotionPercent);
  let rewards = { discountCents: 0, pointsRedeemed: 0, pointsEarned: 0 };
  if (o.memberId) {
    // undo this order's old points, then apply the rule again to the new amount
    const m = await tx.user.findUniqueOrThrow({ where: { id: o.memberId }, select: { points: true } });
    const base = Math.max(0, m.points + o.pointsRedeemed - o.pointsEarned);
    rewards = calculateRewards(subtotalCents - promotionCents, base, o.pointsRedeemed > 0);
    await tx.user.update({ where: { id: o.memberId }, data: { points: base - rewards.pointsRedeemed + rewards.pointsEarned } });
  }
  const r = await tx.order.updateMany({
    where: { id: o.id, status: "PLACED" },
    data: { subtotalCents, promotionCents, discountCents: rewards.discountCents, pointsRedeemed: rewards.pointsRedeemed, pointsEarned: rewards.pointsEarned, totalCents: subtotalCents - promotionCents - rewards.discountCents },
  });
  if (r.count === 0) throw new ApiError(409, "INVALID_TRANSITION", "The order changed; only PLACED orders can be edited");
}
async function openOrderLine(orderId: string, itemId: string) {
  const o = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: { include: { toppings: true } } } });
  const line = o.items.find((i) => i.id === itemId);
  if (!line) throw new ApiError(404, "NOT_FOUND", "Line not found in this order");
  if (o.status !== "PLACED") throw new ApiError(409, "INVALID_TRANSITION", `Order is ${o.status}, only PLACED orders can be edited`);
  return { o, line };
}

/** CR-02 F-21 (FR-24, BR-30): the owner changes quantity, toppings, sweetness or note of one line of a PLACED order. */
export async function editLine(orderId: string, itemId: string, body: unknown) {
  const allowed = ["quantity", "toppingIds", "sweetness", "note"];
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "VALIDATION_ERROR", "Body must be an object");
  const b = body as Record<string, unknown>;
  const keys = Object.keys(b);
  if (keys.length === 0 || keys.some((k) => !allowed.includes(k))) throw new ApiError(400, "VALIDATION_ERROR", `Send one or more of ${allowed.join(", ")}`);
  const { o, line } = await openOrderLine(orderId, itemId);
  const merged = {
    menuItemId: line.menuItemId,
    quantity: "quantity" in b ? b.quantity : line.quantity,
    toppingIds: "toppingIds" in b ? b.toppingIds : line.toppings.map((t) => t.toppingId),
    sweetness: "sweetness" in b ? b.sweetness : line.sweetness,
    note: "note" in b ? b.note : line.note,
  };
  const v = validateOrderBody({ items: [merged] });
  if (!v.ok || !v.value) throw new ApiError(400, "VALIDATION_ERROR", v.error ?? "Invalid line");
  const [priced] = await priceLines(v.value.items, o.shopId);
  const updated = await prisma.$transaction(async (tx) => {
    await recalc(tx, o, o.subtotalCents - line.lineTotalCents + priced.total);
    await tx.orderItemTopping.deleteMany({ where: { orderItemId: line.id } });
    const { position: _p, ...row } = lineRows([priced], line.position)[0];
    await tx.orderItem.update({ where: { id: line.id }, data: row });
    return tx.order.findUniqueOrThrow({ where: { id: o.id }, include: orderInclude });
  });
  return present(updated);
}

/** CR-02 F-21 (BR-30): the owner removes one line; the last line cannot be removed (cancel the order instead). */
export async function removeLine(orderId: string, itemId: string) {
  const { o, line } = await openOrderLine(orderId, itemId);
  if (o.items.length <= 1) throw new ApiError(409, "LAST_LINE", "This is the only drink in the order. Cancel the order instead.");
  const updated = await prisma.$transaction(async (tx) => {
    await recalc(tx, o, o.subtotalCents - line.lineTotalCents);
    await tx.orderItem.delete({ where: { id: line.id } });
    return tx.order.findUniqueOrThrow({ where: { id: o.id }, include: orderInclude });
  });
  return present(updated);
}

/** Sprint 3 F-13 (FR-15, BR-27): the owner adds lines to a PLACED order; totals, promotion and points are recalculated in one transaction. */
export async function addItems(orderId: string, body: unknown) {
  const v = validateOrderBody({ items: (body as { items?: unknown })?.items });
  if (!v.ok || !v.value) throw new ApiError(400, "VALIDATION_ERROR", v.error ?? "Invalid lines");
  if (body && typeof body === "object" && Object.keys(body).some((k) => k !== "items")) throw new ApiError(400, "VALIDATION_ERROR", "Only items can be sent");
  const o = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
  if (o.status !== "PLACED") throw new ApiError(409, "INVALID_TRANSITION", `Order is ${o.status}, only PLACED orders can be changed`);
  const have = new Set(o.items.map((i) => i.menuItemId));
  if (v.value.items.some((l) => have.has(l.menuItemId))) throw new ApiError(400, "VALIDATION_ERROR", "That drink is already in the order; change it in a new order");
  if (o.items.length + v.value.items.length > LIMITS.maxLines) throw new ApiError(400, "VALIDATION_ERROR", `An order can have at most ${LIMITS.maxLines} lines`);
  const lines = await priceLines(v.value.items, o.shopId);
  const updated = await prisma.$transaction(async (tx) => {
    await recalc(tx, o, o.subtotalCents + lines.reduce((s, x) => s + x.total, 0));
    for (const row of lineRows(lines, o.items.length)) await tx.orderItem.create({ data: { orderId: o.id, ...row } });
    return tx.order.findUniqueOrThrow({ where: { id: o.id }, include: orderInclude });
  });
  return present(updated);
}