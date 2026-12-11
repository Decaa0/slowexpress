import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { api, auth, drink, guest, login, prisma, resetDb, tableCode, topping } from "../helpers";
import { bangkokDay } from "../../src/domain/report";

// Sprint 3 (contract sprint-3 v1.0): F-12 sales summary, F-11 tables/QR, F-13 add items, F-19 sweetness.
async function cleanTables() {
  const extra = await prisma.diningTable.findMany({ where: { label: { startsWith: "T3-" } }, select: { id: true } });
  await prisma.guestSession.deleteMany({ where: { tableId: { in: extra.map((t) => t.id) } } });
  await prisma.diningTable.deleteMany({ where: { id: { in: extra.map((t) => t.id) } } });
  await prisma.shop.updateMany({ data: { memberDiscountPercent: 0 } });
}
beforeEach(async () => { await resetDb(); await cleanTables(); });
afterAll(cleanTables);

const post = (path: string, token: string, body: object = {}) => api().post(path).set(auth(token)).send(body);
const line = async (name = "Thai Milk Tea", quantity = 1, extra: object = {}) => ({ menuItemId: await drink(name), quantity, toppingIds: [], ...extra });
const place = async (token: string, lines?: object[], body: object = {}) => (await post("/api/orders", token, { items: lines ?? [await line()], ...body })).body;

describe("F-12 daily sales summary", () => {
  it("TEST-60 / AC-60: counts all but REJECTED/CANCELLED, sums PAID only, top 3 by quantity", async () => {
    const op = await login("slow@demo.test");
    const placed = await place(await guest(), [await line("Thai Milk Tea", 3)]);
    const a = await place(await guest(), [await line("Matcha Latte", 2)]); await post(`/api/orders/${a.id}/accept`, op); await post(`/api/orders/${a.id}/pay`, op);
    const s = await place(await guest(), [await line("Americano", 1), await line("Thai Milk Tea", 1)]); await post(`/api/orders/${s.id}/accept`, op);
    await post(`/api/orders/${s.id}/status`, op, { status: "PREPARING" }); await post(`/api/orders/${s.id}/status`, op, { status: "SERVED" }); await post(`/api/orders/${s.id}/pay`, op);
    const r = await place(await guest(), [await line("Peach Oolong", 9)]); await post(`/api/orders/${r.id}/reject`, op, { reason: "Sold out" });
    const g = await guest(); const c = await place(g, [await line("Peach Oolong", 9)]); await post(`/api/orders/${c.id}/cancel`, g);
    const res = await api().get(`/api/reports/daily?date=${bangkokDay(new Date())}`).set(auth(op));
    expect(res.status).toBe(200);
    expect(res.body.ordersCount).toBe(3);
    expect(res.body.paidOrders).toBe(2);
    expect(res.body.paidRevenueCents).toBe(a.totalCents + s.totalCents);
    expect(res.body.topItems).toEqual([{ name: "Thai Milk Tea", quantity: 4 }, { name: "Matcha Latte", quantity: 2 }, { name: "Americano", quantity: 1 }]);
    expect(placed.status).toBe("PLACED");
  });
  it("TEST-61 / AC-61: other shop and other day not counted; Bangkok day boundary exact", async () => {
    const op = await login("slow@demo.test");
    const late = await place(await guest()); const next = await place(await guest());
    await prisma.order.update({ where: { id: late.id }, data: { createdAt: new Date("2026-12-01T16:59:59.000Z") } }); // 23:59:59 Bangkok, 1 Dec
    await prisma.order.update({ where: { id: next.id }, data: { createdAt: new Date("2026-12-01T17:00:00.000Z") } }); // 00:00 Bangkok, 2 Dec
    const cafe = await place(await guest("DC-1"), [await line("Cafe Latte")]);
    await prisma.order.update({ where: { id: cafe.id }, data: { createdAt: new Date("2026-12-01T10:00:00.000Z") } });
    expect((await api().get("/api/reports/daily?date=2026-12-01").set(auth(op))).body.ordersCount).toBe(1);
    expect((await api().get("/api/reports/daily?date=2026-12-02").set(auth(op))).body.ordersCount).toBe(1);
    expect(bangkokDay(new Date("2026-12-01T16:59:59.000Z"))).toBe("2026-12-01");
    expect(bangkokDay(new Date("2026-12-01T17:00:00.000Z"))).toBe("2026-12-02");
  });
  it("TEST-62 / AC-62: bad date 400, customer 403", async () => {
    const op = await login("slow@demo.test");
    expect((await api().get("/api/reports/daily").set(auth(op))).status).toBe(400);
    expect((await api().get("/api/reports/daily?date=2026-13-40").set(auth(op))).status).toBe(400);
    expect((await api().get("/api/reports/daily?date=2026-02-30").set(auth(op))).status).toBe(400);
    expect((await api().get("/api/reports/daily?date=2026-12-01").set(auth(await guest()))).status).toBe(403);
  });
});

describe("F-11 table and QR management", () => {
  it("TEST-63 / AC-63: add, deactivate, regenerate code; old code 404 and old guests cannot order", async () => {
    const op = await login("slow@demo.test");
    const list = await api().get("/api/tables/manage").set(auth(op));
    expect(list.status).toBe(200); expect(list.body.map((t: { label: string }) => t.label)).toEqual(expect.arrayContaining(["SE-1", "SE-2", "SE-3"]));
    expect(list.body.map((t: { label: string }) => t.label)).not.toContain("DC-1");
    const t = await post("/api/tables", op, { label: "T3-A" });
    expect(t.status).toBe(201); expect(t.body.code).toMatch(/^[A-Za-z0-9_-]{16,}$/);
    const g = (await api().post("/api/guest-sessions").send({ tableCode: t.body.code })).body.token as string;
    expect((await post("/api/orders", g, { items: [await line()] })).status).toBe(201);
    const re = await post(`/api/tables/${t.body.id}/regenerate-code`, op);
    expect(re.status).toBe(200); expect(re.body.code).not.toBe(t.body.code);
    expect((await api().get(`/api/tables/${t.body.code}`)).status).toBe(404);
    expect((await api().get(`/api/tables/${re.body.code}`)).status).toBe(200);
    expect((await post("/api/orders", g, { items: [await line()] })).status).toBe(401);
    const off = await api().patch(`/api/tables/${t.body.id}`).set(auth(op)).send({ active: false });
    expect(off.status).toBe(200); expect(off.body.active).toBe(false);
    expect((await api().get(`/api/tables/${re.body.code}`)).status).toBe(404);
  });
  it("TEST-64 / AC-64: duplicate label 409, bad label 400, customer 403, other shop 404", async () => {
    const op = await login("slow@demo.test");
    expect((await post("/api/tables", op, { label: "SE-1" })).status).toBe(409);
    expect((await post("/api/tables", op, { label: "" })).status).toBe(400);
    expect((await post("/api/tables", op, { label: "X".repeat(11) })).status).toBe(400);
    expect((await post("/api/tables", await guest(), { label: "T3-B" })).status).toBe(403);
    const se1 = await prisma.diningTable.findFirstOrThrow({ where: { label: "SE-1" } });
    const cafe = await login("cafe@demo.test");
    expect((await post(`/api/tables/${se1.id}/regenerate-code`, cafe)).status).toBe(404);
    expect((await api().patch(`/api/tables/${se1.id}`).set(auth(cafe)).send({ active: false })).status).toBe(404);
    expect((await prisma.diningTable.findUniqueOrThrow({ where: { id: se1.id } })).active).toBe(true);
  });
});

describe("F-13 add items to an open order", () => {
  it("TEST-65 / AC-65: owner adds lines; totals, promotion and points recalculated", async () => {
    const op = await login("slow@demo.test");
    await api().put("/api/shop/promotion").set(auth(op)).send({ memberDiscountPercent: 10 });
    const alice = await login("alice@demo.test");
    await prisma.user.update({ where: { email: "alice@demo.test" }, data: { points: 0 } });
    const o = await place(alice, [await line("Thai Milk Tea", 2)], { tableCode: await tableCode("SE-1") }); // 9000 -> promo 900 -> 8100, earn 8
    expect(o.totalCents).toBe(8100); expect(o.pointsEarned).toBe(8);
    await api().put("/api/shop/promotion").set(auth(op)).send({ memberDiscountPercent: 0 }); // order keeps its own 10 %
    const r = await post(`/api/orders/${o.id}/items`, alice, { items: [await line("Matcha Latte", 1, { toppingIds: [await topping("Cream Cheese")] })] });
    expect(r.status).toBe(200);
    const sub = 9000 + 6000 + (await prisma.topping.findFirstOrThrow({ where: { name: "Cream Cheese" } })).priceCents;
    expect(r.body.items).toHaveLength(2); expect(r.body.subtotalCents).toBe(sub);
    expect(r.body.promotionCents).toBe(Math.floor(sub / 10)); expect(r.body.totalCents).toBe(sub - Math.floor(sub / 10));
    expect(r.body.pointsEarned).toBe(Math.floor((sub - Math.floor(sub / 10)) / 1000));
    expect((await prisma.user.findFirstOrThrow({ where: { email: "alice@demo.test" } })).points).toBe(r.body.pointsEarned);
  });
  it("TEST-66 / AC-66: non-PLACED 409, other customer 404, operator 403, bad line 400 and nothing stored", async () => {
    const op = await login("slow@demo.test"); const g = await guest();
    const o = await place(g);
    expect((await post(`/api/orders/${o.id}/items`, await guest(), { items: [await line("Americano")] })).status).toBe(404);
    expect((await post(`/api/orders/${o.id}/items`, op, { items: [await line("Americano")] })).status).toBe(403);
    expect((await post(`/api/orders/${o.id}/items`, g, { items: [await line("Americano", 11)] })).status).toBe(400);
    expect((await post(`/api/orders/${o.id}/items`, g, { items: [await line("Cafe Latte")] })).status).toBe(400);
    expect((await post(`/api/orders/${o.id}/items`, g, { items: [await line("Thai Milk Tea")] })).status).toBe(400); // already in the order
    expect((await prisma.orderItem.count({ where: { orderId: o.id } }))).toBe(1);
    await post(`/api/orders/${o.id}/accept`, op);
    expect((await post(`/api/orders/${o.id}/items`, g, { items: [await line("Americano")] })).status).toBe(409);
  });
});

describe("F-19 sweetness level", () => {
  it("TEST-67 / AC-67: 0/25/50/75/100 stored, omitted 100, others 400, price unchanged", async () => {
    const g = await guest();
    const o = await place(g, [await line("Thai Milk Tea", 1, { sweetness: 25 }), await line("Americano", 1)]);
    expect(o.items.map((i: { sweetness: number }) => i.sweetness)).toEqual([25, 100]);
    expect(o.totalCents).toBe(4500 + 4500);
    for (const s of [0, 50, 75, 100]) expect((await post("/api/orders", g, { items: [await line("Matcha Latte", 1, { sweetness: s })] })).status).toBe(201);
    const before = await prisma.order.count();
    for (const bad of [10, -25, 125, "50", null, 50.5]) expect((await post("/api/orders", g, { items: [await line("Matcha Latte", 1, { sweetness: bad })] })).status).toBe(400);
    expect(await prisma.order.count()).toBe(before);
  });
  it("TEST-68 / AC-68 (API part): staff list and customer detail return each line's sweetness", async () => {
    const op = await login("slow@demo.test"); const g = await guest();
    const o = await place(g, [await line("Thai Milk Tea", 1, { sweetness: 75 })]);
    const staff = (await api().get("/api/orders").set(auth(op))).body.find((x: { id: string }) => x.id === o.id);
    expect(staff.items[0].sweetness).toBe(75);
    expect((await api().get(`/api/orders/${o.id}`).set(auth(g))).body.items[0].sweetness).toBe(75);
  });
});
