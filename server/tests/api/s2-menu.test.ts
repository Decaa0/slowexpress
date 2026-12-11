import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { api, auth, drink, guest, login, prisma, resetDb, tableCode } from "../helpers";

// Sprint 2 issue 2.2: F-10 menu management, F-17 member promotion, F-14 performance (contract sprint-2 v1.0).
const TMP = "T2 ";
async function clean() {
  const items = await prisma.menuItem.findMany({ where: { name: { startsWith: TMP } }, select: { id: true } });
  const ids = items.map((i) => i.id);
  await prisma.orderItemTopping.deleteMany({ where: { orderItem: { menuItemId: { in: ids } } } });
  await prisma.orderItem.deleteMany({ where: { menuItemId: { in: ids } } });
  await prisma.menuItem.deleteMany({ where: { id: { in: ids } } });
  await prisma.topping.deleteMany({ where: { name: { startsWith: TMP } } });
  await prisma.shop.updateMany({ data: { memberDiscountPercent: 0 } });
  await prisma.menuItem.updateMany({ where: { name: "Thai Milk Tea" }, data: { priceCents: 4500, available: true } });
}
beforeEach(async () => { await resetDb(); await clean(); });
afterAll(clean);

const send = (method: "post" | "patch" | "put", path: string, token: string, body: object) => api()[method](path).set(auth(token)).send(body);
const item = (o: object = {}) => ({ name: `${TMP}Brown Sugar`, category: "Milk Tea", priceCents: 5500, ...o });

describe("F-10 menu management", () => {
  it("TEST-47 / AC-47: list incl. unavailable, create at boundaries, reject bad bodies, duplicate 409", async () => {
    const op = await login("slow@demo.test");
    const list = await api().get("/api/menu/manage").set(auth(op));
    expect(list.status).toBe(200);
    expect(list.body.items.map((i: { name: string }) => i.name)).toContain("Mango Sago"); // unavailable one is listed
    const cafeNames = (await prisma.menuItem.findMany({ where: { shop: { name: "Demo Cafe" } } })).map((i) => i.name);
    expect(cafeNames.length).toBeGreaterThan(0);
    expect(list.body.items.filter((i: { name: string }) => cafeNames.includes(i.name))).toEqual([]);
    expect(Array.isArray(list.body.toppings)).toBe(true);
    expect((await send("post", "/api/menu/items", op, item({ name: `${TMP}Low`, priceCents: 100 }))).status).toBe(201);
    const hi = await send("post", "/api/menu/items", op, item({ name: `${TMP}High`, priceCents: 100000 }));
    expect(hi.status).toBe(201); expect(hi.body.available).toBe(true);
    for (const bad of [item({ priceCents: 99 }), item({ priceCents: 100001 }), item({ priceCents: 1.5 }), item({ name: "A" }), item({ name: "A".repeat(41) }), item({ x: 1 }), item({ category: "" })])
      expect((await send("post", "/api/menu/items", op, bad)).status).toBe(400);
    expect((await send("post", "/api/menu/items", op, item({ name: `${TMP}High` }))).status).toBe(409);
    expect((await send("post", "/api/menu/items", op, item({ name: "Thai Milk Tea" }))).body.error.code).toBe("DUPLICATE_NAME");
    const top = await send("post", "/api/menu/toppings", op, { name: `${TMP}Jelly`, priceCents: 0 });
    expect(top.status).toBe(201);
    expect((await send("post", "/api/menu/toppings", op, { name: `${TMP}Big`, priceCents: 10001 })).status).toBe(400);
    expect((await send("post", "/api/menu/toppings", op, { name: `${TMP}Jelly`, priceCents: 500 })).status).toBe(409);
    expect((await send("post", "/api/menu/items", await guest(), item())).status).toBe(403);
    expect((await api().get("/api/menu/manage").set(auth(await login("alice@demo.test")))).status).toBe(403);
  });

  it("TEST-48 / AC-48: edit price/availability; old order keeps price; item leaves the menu; 404/403", async () => {
    const op = await login("slow@demo.test"); const g = await guest();
    const id = await drink("Thai Milk Tea");
    const before = (await api().post("/api/orders").set(auth(g)).send({ items: [{ menuItemId: id, quantity: 1, toppingIds: [] }] })).body;
    const ed = await send("patch", `/api/menu/items/${id}`, op, { priceCents: 4900 });
    expect(ed.status).toBe(200); expect(ed.body.priceCents).toBe(4900);
    expect((await api().get(`/api/orders/${before.id}`).set(auth(g))).body.items[0].unitPriceCents).toBe(4500);
    expect((await send("patch", `/api/menu/items/${id}`, op, { available: false })).status).toBe(200);
    const menu = (await api().get("/api/menu").set(auth(g))).body;
    expect(menu.categories.flatMap((c: { items: { name: string }[] }) => c.items.map((i) => i.name))).not.toContain("Thai Milk Tea");
    expect((await send("patch", `/api/menu/items/${id}`, op, { priceCents: 50 })).status).toBe(400);
    expect((await send("patch", `/api/menu/items/${id}`, op, { colour: "red" })).status).toBe(400);
    expect((await send("patch", `/api/menu/items/${id}`, await login("cafe@demo.test"), { priceCents: 4000 })).status).toBe(404);
    expect((await send("patch", `/api/menu/items/${id}`, g, { priceCents: 4000 })).status).toBe(403);
    expect((await prisma.menuItem.findUniqueOrThrow({ where: { id } })).priceCents).toBe(4900);
  });
});

describe("F-17 member promotion", () => {
  it("TEST-49 / AC-49: percent rule, members only, copied into the order", async () => {
    const op = await login("slow@demo.test");
    for (const bad of [51, -1, 1.5, "10"]) expect((await send("put", "/api/shop/promotion", op, { memberDiscountPercent: bad })).status).toBe(400);
    expect((await send("put", "/api/shop/promotion", await login("alice@demo.test"), { memberDiscountPercent: 10 })).status).toBe(403);
    const set = await send("put", "/api/shop/promotion", op, { memberDiscountPercent: 10 });
    expect(set.status).toBe(200); expect(set.body.memberDiscountPercent).toBe(10);
    const alice = await login("alice@demo.test");
    await prisma.user.update({ where: { email: "alice@demo.test" }, data: { points: 350 } });
    const code = await tableCode("SE-1");
    expect((await api().get(`/api/menu?tableCode=${code}`).set(auth(alice))).body.memberDiscountPercent).toBe(10);
    const m = (await api().post("/api/orders").set(auth(alice)).send({ tableCode: code, redeemPoints: true, items: [{ menuItemId: await drink("Thai Milk Tea"), quantity: 1, toppingIds: [] }] })).body;
    expect(m.subtotalCents).toBe(4500); expect(m.promotionCents).toBe(450);
    expect(m.pointsRedeemed).toBe(350); expect(m.totalCents).toBe(4500 - 450 - 3500);
    const g = (await api().post("/api/orders").set(auth(await guest())).send({ items: [{ menuItemId: await drink("Thai Milk Tea"), quantity: 1, toppingIds: [] }] })).body;
    expect(g.promotionCents).toBe(0); expect(g.totalCents).toBe(4500);
    await send("put", "/api/shop/promotion", op, { memberDiscountPercent: 20 });
    const again = (await api().get(`/api/orders/${m.id}`).set(auth(alice))).body;
    expect(again.promotionCents).toBe(450); expect(again.totalCents).toBe(550);
  });
});

describe("F-14 performance", () => {
  it("TEST-50 / AC-50: menu and order list median under 500 ms on seeded data", async () => {
    const g = await guest();
    for (let i = 0; i < 5; i++) await api().post("/api/orders").set(auth(g)).send({ items: [{ menuItemId: await drink("Thai Milk Tea"), quantity: 1, toppingIds: [] }] });
    const median = async (path: string) => {
      const t: number[] = [];
      for (let i = 0; i < 5; i++) { const s = performance.now(); expect((await api().get(path).set(auth(g))).status).toBe(200); t.push(performance.now() - s); }
      return t.sort((a, b) => a - b)[2];
    };
    const menu = await median("/api/menu"); const orders = await median("/api/orders");
    console.log(`TEST-50 median ms: menu=${menu.toFixed(1)} orders=${orders.toFixed(1)}`);
    expect(menu).toBeLessThan(500); expect(orders).toBeLessThan(500);
  });
});
