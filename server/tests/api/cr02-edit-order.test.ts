import { describe, it, expect, beforeEach } from "vitest";
import { api, auth, drink, guest, login, prisma, resetDb, tableCode, topping } from "../helpers";

// CR-02 / F-21 (FR-24, BR-30): the customer edits or removes drinks of their own PLACED order; lines carry pictures.
beforeEach(async () => { await resetDb(); await prisma.shop.updateMany({ data: { memberDiscountPercent: 0 } }); });
const post = (path: string, token: string, body: object = {}) => api().post(path).set(auth(token)).send(body);
const patch = (path: string, token: string, body: object) => api().patch(path).set(auth(token)).send(body);
const del = (path: string, token: string) => api().delete(path).set(auth(token));
const line = async (name: string, extra: object = {}) => ({ menuItemId: await drink(name), quantity: 1, toppingIds: [], ...extra });

describe("CR-02 edit an open order", () => {
  it("TEST-71 / AC-71: lines return their id and pictures (drink imageKey, topping imageKeys)", async () => {
    const g = await guest();
    const o = (await post("/api/orders", g, { items: [await line("Thai Milk Tea", { toppingIds: [await topping("Boba Pearls")] })] })).body;
    expect(o.items[0].id).toMatch(/^[0-9a-f-]{36}$/);
    expect(o.items[0].imageKey).toBe("thai-milk-tea");
    expect(o.items[0].toppings[0].imageKey).toBe("boba");
  });

  it("TEST-72 / AC-72: owner changes toppings, sweetness, quantity and note of a line; totals and points recalculated", async () => {
    const alice = await login("alice@demo.test");
    await prisma.user.update({ where: { email: "alice@demo.test" }, data: { points: 0 } });
    const o = (await post("/api/orders", alice, { tableCode: await tableCode("SE-1"), items: [await line("Thai Milk Tea"), await line("Americano")] })).body;
    expect(o.totalCents).toBe(9000); expect(o.pointsEarned).toBe(9);
    const id = o.items[0].id;
    const r = await patch(`/api/orders/${o.id}/items/${id}`, alice, { quantity: 2, toppingIds: [await topping("Cream Cheese")], sweetness: 50, note: "less ice" });
    expect(r.status).toBe(200);
    const l = r.body.items.find((x: { id: string }) => x.id === id);
    expect(l).toMatchObject({ quantity: 2, sweetness: 50, note: "less ice", lineTotalCents: (4500 + 1500) * 2 });
    expect(l.toppings.map((t: { toppingName: string }) => t.toppingName)).toEqual(["Cream Cheese"]);
    expect(r.body.subtotalCents).toBe(12000 + 4500); expect(r.body.totalCents).toBe(16500); expect(r.body.pointsEarned).toBe(16);
    expect((await prisma.user.findFirstOrThrow({ where: { email: "alice@demo.test" } })).points).toBe(16);
    expect(r.body.items.map((x: { itemName: string }) => x.itemName)).toEqual(["Thai Milk Tea", "Americano"]); // order of lines kept
  });

  it("TEST-73 / AC-73: owner removes a line; the last line cannot be removed (cancel instead)", async () => {
    const g = await guest();
    const o = (await post("/api/orders", g, { items: [await line("Thai Milk Tea"), await line("Americano")] })).body;
    const r = await del(`/api/orders/${o.id}/items/${o.items[1].id}`, g);
    expect(r.status).toBe(200); expect(r.body.items).toHaveLength(1); expect(r.body.totalCents).toBe(4500);
    const last = await del(`/api/orders/${o.id}/items/${o.items[0].id}`, g);
    expect(last.status).toBe(409); expect(last.body.error.code).toBe("LAST_LINE");
    expect(await prisma.orderItem.count({ where: { orderId: o.id } })).toBe(1);
  });

  it("TEST-74 / AC-74: non-PLACED 409, other customer 404, operator 403, bad body 400, other order's line 404; nothing changes", async () => {
    const op = await login("slow@demo.test"); const g = await guest();
    const o = (await post("/api/orders", g, { items: [await line("Thai Milk Tea"), await line("Americano")] })).body;
    const other = (await post("/api/orders", g, { items: [await line("Matcha Latte")] })).body;
    const path = `/api/orders/${o.id}/items/${o.items[0].id}`;
    expect((await patch(path, await guest(), { quantity: 2 })).status).toBe(404);
    expect((await patch(path, op, { quantity: 2 })).status).toBe(403);
    for (const bad of [{ quantity: 11 }, { quantity: 0 }, { sweetness: 60 }, { toppingIds: ["a", "b", "c", "d"] }, { menuItemId: "x" }, {}])
      expect((await patch(path, g, bad)).status).toBe(400);
    expect((await patch(path, g, { toppingIds: [await topping("Whipped Cream")] })).status).toBe(400); // another shop's topping
    expect((await patch(`/api/orders/${o.id}/items/${other.items[0].id}`, g, { quantity: 2 })).status).toBe(404);
    expect((await del(`/api/orders/${o.id}/items/${other.items[0].id}`, g)).status).toBe(404);
    await post(`/api/orders/${o.id}/accept`, op);
    expect((await patch(path, g, { quantity: 2 })).status).toBe(409);
    expect((await del(path, g)).status).toBe(409);
    const row = await prisma.order.findUniqueOrThrow({ where: { id: o.id }, include: { items: true } });
    expect(row.totalCents).toBe(9000); expect(row.items.every((i) => i.quantity === 1)).toBe(true);
  });
});
