import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { api, auth, drink, guest, login, prisma, resetDb, tableCode } from "../helpers";

// Sprint 2 issue 2.1: F-07 kitchen, F-18 ready board, F-08 payment, F-09 cancel (contract sprint-2 v1.0).
beforeAll(resetDb);
beforeEach(resetDb);

const place = async (token: string, callName?: string) =>
  (await api().post("/api/orders").set(auth(token)).send({ callName, items: [{ menuItemId: await drink("Thai Milk Tea"), quantity: 1, toppingIds: [] }] })).body.id as string;
const post = (path: string, token: string, body: object = {}) => api().post(path).set(auth(token)).send(body);
const row = (id: string) => prisma.order.findUniqueOrThrow({ where: { id } }) as Promise<Record<string, unknown>>;
const accepted = async (op: string, g?: string) => { const id = await place(g ?? (await guest()), "Mint"); await post(`/api/orders/${id}/accept`, op); return id; };

describe("F-07 kitchen workflow", () => {
  it("TEST-40 / AC-40: ACCEPTED -> PREPARING -> SERVED with timestamps", async () => {
    const op = await login("slow@demo.test"); const id = await accepted(op);
    const a = await post(`/api/orders/${id}/status`, op, { status: "PREPARING" });
    expect(a.status).toBe(200); expect(a.body.status).toBe("PREPARING");
    const b = await post(`/api/orders/${id}/status`, op, { status: "SERVED" });
    expect(b.status).toBe(200); expect(b.body.status).toBe("SERVED");
    const r = await row(id); expect(r.preparingAt).toBeTruthy(); expect(r.servedAt).toBeTruthy();
  });
  it("TEST-41 / AC-41: wrong moves 409, bad body 400, nothing changes", async () => {
    const op = await login("slow@demo.test");
    const placed = await place(await guest());
    expect((await post(`/api/orders/${placed}/status`, op, { status: "PREPARING" })).status).toBe(409);
    const id = await accepted(op);
    expect((await post(`/api/orders/${id}/status`, op, { status: "SERVED" })).status).toBe(409);
    expect((await post(`/api/orders/${id}/status`, op, { status: "COOKING" })).status).toBe(400);
    expect((await post(`/api/orders/${id}/status`, op, { status: "PREPARING", x: 1 })).status).toBe(400);
    await post(`/api/orders/${id}/status`, op, { status: "PREPARING" });
    expect((await post(`/api/orders/${id}/status`, op, { status: "PREPARING" })).status).toBe(409);
    await post(`/api/orders/${id}/status`, op, { status: "SERVED" });
    expect((await post(`/api/orders/${id}/status`, op, { status: "PREPARING" })).status).toBe(409);
    expect((await row(placed)).status).toBe("PLACED"); expect((await row(id)).status).toBe("SERVED");
  });
  it("TEST-42 / AC-42: customers 403, other shop 404", async () => {
    const op = await login("slow@demo.test"); const g = await guest(); const id = await accepted(op, g);
    expect((await post(`/api/orders/${id}/status`, g, { status: "PREPARING" })).status).toBe(403);
    expect((await post(`/api/orders/${id}/status`, await login("alice@demo.test"), { status: "PREPARING" })).status).toBe(403);
    expect((await post(`/api/orders/${id}/status`, await login("cafe@demo.test"), { status: "PREPARING" })).status).toBe(404);
    expect((await row(id)).status).toBe("ACCEPTED");
  });
});

describe("F-18 ready board", () => {
  it("TEST-43 / AC-43: public, only recent SERVED call names of that shop, no private fields", async () => {
    const op = await login("slow@demo.test");
    const serve = async (name: string) => { const id = await accepted(op); await post(`/api/orders/${id}/status`, op, { status: "PREPARING" }); await post(`/api/orders/${id}/status`, op, { status: "SERVED" }); return id; };
    const old = await serve("Old"); await prisma.order.update({ where: { id: old }, data: { servedAt: new Date(Date.now() - 31 * 60000), callName: "Old" } });
    const fresh = await serve("Mint");
    await accepted(op); // accepted but not served: not on the board
    const shopId = (await row(fresh)).shopId as string;
    const r = await api().get(`/api/shops/${shopId}/ready`);
    expect(r.status).toBe(200);
    expect(r.body.ready.map((x: { callName: string }) => x.callName)).toEqual(["Mint"]);
    expect(Object.keys(r.body.ready[0]).sort()).toEqual(["callName", "servedAt", "tableLabel"]);
    expect(JSON.stringify(r.body)).not.toMatch(/totalCents|items|email|memberId|"id":"[0-9a-f-]{36}","callName/);
    expect((await api().get(`/api/shops/00000000-0000-0000-0000-000000000000/ready`)).status).toBe(404);
  });
});

describe("F-08 simulated payment", () => {
  it("TEST-44 / AC-44: pay rules", async () => {
    const op = await login("slow@demo.test"); const g = await guest();
    const placed = await place(g);
    expect((await post(`/api/orders/${placed}/pay`, op)).status).toBe(409);
    const id = await accepted(op);
    expect((await post(`/api/orders/${id}/pay`, g)).status).toBe(403);
    expect((await post(`/api/orders/${id}/pay`, await login("cafe@demo.test"))).status).toBe(404);
    const p = await post(`/api/orders/${id}/pay`, op);
    expect(p.status).toBe(200); expect(p.body.paymentStatus).toBe("PAID");
    expect((await row(id)).paidAt).toBeTruthy();
    const again = await post(`/api/orders/${id}/pay`, op);
    expect(again.status).toBe(409); expect(again.body.error.code).toBe("ALREADY_PAID");
    const rej = await place(await guest()); await post(`/api/orders/${rej}/reject`, op, { reason: "Sold out" });
    expect((await post(`/api/orders/${rej}/pay`, op)).status).toBe(409);
  });
});

describe("F-09 cancel own order", () => {
  it("TEST-45 / AC-45: owner cancels while PLACED; others refused", async () => {
    const op = await login("slow@demo.test"); const g = await guest(); const id = await place(g);
    expect((await post(`/api/orders/${id}/cancel`, await guest())).status).toBe(404);
    expect((await post(`/api/orders/${id}/cancel`, op)).status).toBe(403);
    const c = await post(`/api/orders/${id}/cancel`, g);
    expect(c.status).toBe(200); expect(c.body.status).toBe("CANCELLED");
    expect((await row(id)).cancelledAt).toBeTruthy();
    expect((await post(`/api/orders/${id}/cancel`, g)).status).toBe(409);
    const acc = await accepted(op, g);
    expect((await post(`/api/orders/${acc}/cancel`, g)).status).toBe(409);
    expect((await post(`/api/orders/${id}/accept`, op)).status).toBe(409);
  });
  it("TEST-46 / AC-46: member cancel returns spent points and removes earned points", async () => {
    const alice = await login("alice@demo.test");
    await prisma.user.update({ where: { email: "alice@demo.test" }, data: { points: 350 } });
    const o = (await api().post("/api/orders").set(auth(alice)).send({ tableCode: await tableCode("SE-1"), redeemPoints: true, items: [{ menuItemId: await drink("Thai Milk Tea"), quantity: 1, toppingIds: [] }] })).body;
    expect(o.pointsRedeemed).toBe(350);
    expect((await post(`/api/orders/${o.id}/cancel`, alice)).status).toBe(200);
    expect((await prisma.user.findFirstOrThrow({ where: { email: "alice@demo.test" } })).points).toBe(350);
    const hist = (await api().get("/api/auth/rewards").set(auth(alice))).body.history as { id: string }[];
    expect(hist.map((h) => h.id)).not.toContain(o.id);
  });
});
