import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { api, auth, drink, guest, login, prisma, resetDb, tableCode } from "../helpers";

// Lab 7 CR-01: operator can reject a PLACED order with a reason (contract v1.2, AC-31..AC-35).
beforeAll(resetDb);
beforeEach(resetDb);

const place = async (token: string) =>
  (await api().post("/api/orders").set(auth(token)).send({ items: [{ menuItemId: await drink("Thai Milk Tea"), quantity: 1, toppingIds: [] }] })).body.id as string;
const reject = (id: string, token: string, body: object) => api().post(`/api/orders/${id}/reject`).set(auth(token)).send(body);
const row = (id: string) => prisma.order.findUniqueOrThrow({ where: { id } }) as Promise<Record<string, unknown>>;

describe("CR-01 reject order (F-06 v1.2)", () => {
  it("TEST-33 / AC-31: operator rejects own-shop PLACED order; 3 and 100 char reasons accepted and stored trimmed", async () => {
    const op = await login("slow@demo.test");
    const a = await place(await guest());
    const r = await reject(a, op, { reason: "  Out  " });
    expect(r.status).toBe(200);
    expect(r.body.status).toBe("REJECTED");
    expect(r.body.rejectionReason).toBe("Out");
    expect(r.body.rejectedAt).toBeTruthy();
    const ra = await row(a);
    expect(ra.status).toBe("REJECTED"); expect(ra.rejectedAt).toBeTruthy(); expect(ra.rejectedById).toBeTruthy(); expect(ra.rejectionReason).toBe("Out");

    const b = await place(await guest());
    const hundred = "x".repeat(100);
    const r2 = await reject(b, op, { reason: ` ${hundred} ` });
    expect(r2.status).toBe(200); expect(r2.body.rejectionReason).toBe(hundred);
  });

  it("TEST-34 / AC-32: invalid reasons and extra keys give 400 and the order stays PLACED", async () => {
    const op = await login("slow@demo.test");
    const id = await place(await guest());
    for (const body of [{}, { reason: "ab" }, { reason: "  ab  " }, { reason: "y".repeat(101) }, { reason: 5 }, { reason: "ok ok", status: "ACCEPTED" }]) {
      const r = await reject(id, op, body);
      expect(r.status, JSON.stringify(body)).toBe(400);
      expect(r.body.error.code).toBe("VALIDATION_ERROR");
    }
    expect((await row(id)).status).toBe("PLACED");
  });

  it("TEST-35 / AC-33: only PLACED can be rejected; REJECTED is final", async () => {
    const op = await login("slow@demo.test");
    const acc = await place(await guest());
    await api().post(`/api/orders/${acc}/accept`).set(auth(op));
    const r1 = await reject(acc, op, { reason: "Too late" });
    expect(r1.status).toBe(409); expect(r1.body.error.code).toBe("INVALID_TRANSITION");
    expect((await row(acc)).status).toBe("ACCEPTED");

    const rej = await place(await guest());
    expect((await reject(rej, op, { reason: "Sold out" })).status).toBe(200);
    const again = await reject(rej, op, { reason: "Again" });
    expect(again.status).toBe(409); expect(again.body.error.code).toBe("INVALID_TRANSITION");
    const acceptRejected = await api().post(`/api/orders/${rej}/accept`).set(auth(op));
    expect(acceptRejected.status).toBe(409); expect(acceptRejected.body.error.code).toBe("INVALID_TRANSITION");
    const after = await row(rej);
    expect(after.status).toBe("REJECTED"); expect(after.rejectionReason).toBe("Sold out"); expect(after.acceptedAt).toBeNull();
  });

  it("TEST-36 / AC-34: guest and member get 403, operator of another shop 404; order unchanged", async () => {
    const g = await guest(); const id = await place(g);
    expect((await reject(id, g, { reason: "No way" })).status).toBe(403);
    expect((await reject(id, await login("alice@demo.test"), { reason: "No way" })).status).toBe(403);
    expect((await reject(id, await login("cafe@demo.test"), { reason: "No way" })).status).toBe(404);
    const r = await row(id);
    expect(r.status).toBe("PLACED"); expect(r.rejectionReason ?? null).toBeNull();
  });

  it("TEST-37 / AC-35: the customer sees REJECTED and the reason; other customers still get 404", async () => {
    const g = await guest(); const id = await place(g);
    await reject(id, await login("slow@demo.test"), { reason: "Milk ran out" });
    const one = await api().get(`/api/orders/${id}`).set(auth(g));
    expect(one.status).toBe(200);
    expect(one.body).toMatchObject({ status: "REJECTED", rejectionReason: "Milk ran out" });
    const list = await api().get("/api/orders").set(auth(g));
    expect(list.body.find((o: { id: string }) => o.id === id)).toMatchObject({ status: "REJECTED", rejectionReason: "Milk ran out" });
    expect((await api().get(`/api/orders/${id}`).set(auth(await guest()))).status).toBe(404);
  });
});

describe("CR-01 v1.2.1 reject corrects member points (AC-36)", () => {
  const memberOrder = async (token: string, name: string, redeemPoints: boolean) =>
    (await api().post("/api/orders").set(auth(token)).send({ tableCode: await tableCode("SE-1"), redeemPoints, items: [{ menuItemId: await drink(name), quantity: 1, toppingIds: [] }] })).body;
  const points = async () => (await prisma.user.findFirstOrThrow({ where: { email: "alice@demo.test" } })).points;

  it("TEST-39 / AC-36: spent points come back, earned points are removed, rejected orders leave the history", async () => {
    const alice = await login("alice@demo.test"); const op = await login("slow@demo.test");
    await prisma.user.update({ where: { email: "alice@demo.test" }, data: { points: 350 } });
    const a = await memberOrder(alice, "Thai Milk Tea", true);   // spends 350, earns 1 -> 1
    const b = await memberOrder(alice, "Iced Mocha", false);     // earns 6 -> 7
    expect(a.pointsRedeemed).toBe(350); expect(await points()).toBe(1 + b.pointsEarned);
    expect((await reject(a.id, op, { reason: "Tea ran out" })).status).toBe(200);
    expect(await points()).toBe(350 + b.pointsEarned);
    expect((await reject(b.id, op, { reason: "Closing now" })).status).toBe(200);
    expect(await points()).toBe(350);
    const hist = (await api().get("/api/auth/rewards").set(auth(alice))).body.history as { id: string }[];
    expect(hist.map((h) => h.id)).not.toContain(a.id);
    expect(hist.map((h) => h.id)).not.toContain(b.id);
  });

  it("TEST-39 / AC-36: balance never goes below 0, and a guest reject changes no member points", async () => {
    const alice = await login("alice@demo.test"); const op = await login("slow@demo.test");
    await prisma.user.update({ where: { email: "alice@demo.test" }, data: { points: 0 } });
    const b = await memberOrder(alice, "Iced Mocha", false);
    expect(b.pointsEarned).toBeGreaterThan(0);
    await prisma.user.update({ where: { email: "alice@demo.test" }, data: { points: 0 } }); // earned points already spent elsewhere
    expect((await reject(b.id, op, { reason: "Closing now" })).status).toBe(200);
    expect(await points()).toBe(0);
    await prisma.user.update({ where: { email: "alice@demo.test" }, data: { points: 40 } });
    const gid = await place(await guest());
    expect((await reject(gid, op, { reason: "Closing now" })).status).toBe(200);
    expect(await points()).toBe(40);
  });
});
