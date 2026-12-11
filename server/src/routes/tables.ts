import { Router } from "express";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { prisma } from "../db";
import { ApiError } from "../errors";
import { config } from "../config";
import { requireAuth, requireOperator } from "../middleware/auth";

export const tablesRouter = Router();
export const guestRouter = Router();
const GUEST_HOURS = 3;

async function activeTable(code: unknown) {
  const t = typeof code === "string" && code ? await prisma.diningTable.findUnique({ where: { code }, include: { shop: true } }) : null;
  if (!t || !t.active) throw new ApiError(404, "NOT_FOUND", "Table not found");
  return t;
}
export const publicTable = (t: { id: string; label: string; shop: { id: string; name: string } }) => ({ shop: { id: t.shop.id, name: t.shop.name }, table: { id: t.id, label: t.label } });

/* Sprint 3 F-11 (FR-13, BR-26): operators manage the tables of their own shop. Registered before /:code. */
const newCode = () => randomUUID().replace(/-/g, "").slice(0, 20);
const tableOut = (t: { id: string; label: string; code: string; active: boolean }) => ({ id: t.id, label: t.label, code: t.code, active: t.active });
const opShopId = (req: import("express").Request) => { const p = req.principal!; return p.kind === "user" ? p.shopId! : ""; };
const ownTable = async (req: import("express").Request) => {
  const t = await prisma.diningTable.findFirst({ where: { id: req.params.id, shopId: opShopId(req) } });
  if (!t) throw new ApiError(404, "NOT_FOUND", "Table not found");
  return t;
};
tablesRouter.get("/manage", requireAuth, requireOperator, async (req, res, next) => {
  try { res.json((await prisma.diningTable.findMany({ where: { shopId: opShopId(req) }, orderBy: { label: "asc" } })).map(tableOut)); } catch (e) { next(e); }
});
tablesRouter.post("/", requireAuth, requireOperator, async (req, res, next) => {
  try {
    const b = req.body ?? {};
    const label = typeof b.label === "string" ? b.label.trim() : "";
    if (Object.keys(b).some((k) => k !== "label") || label.length < 1 || label.length > 10) throw new ApiError(400, "VALIDATION_ERROR", "label must be 1..10 characters");
    const shopId = opShopId(req);
    if (await prisma.diningTable.findFirst({ where: { shopId, label } })) throw new ApiError(409, "DUPLICATE_LABEL", "A table with that label already exists");
    res.status(201).json(tableOut(await prisma.diningTable.create({ data: { shopId, label, code: newCode() } })));
  } catch (e) { next(e); }
});
tablesRouter.patch("/:id", requireAuth, requireOperator, async (req, res, next) => {
  try {
    const t = await ownTable(req);
    const b = req.body ?? {};
    if (Object.keys(b).length !== 1 || typeof b.active !== "boolean") throw new ApiError(400, "VALIDATION_ERROR", "Only active (true/false) can be changed");
    res.json(tableOut(await prisma.diningTable.update({ where: { id: t.id }, data: { active: b.active } })));
  } catch (e) { next(e); }
});
tablesRouter.post("/:id/regenerate-code", requireAuth, requireOperator, async (req, res, next) => {
  try {
    const t = await ownTable(req);
    // the old code stops working and guest sessions opened with it can no longer act (BR-26)
    const [row] = await prisma.$transaction([
      prisma.diningTable.update({ where: { id: t.id }, data: { code: newCode() } }),
      prisma.guestSession.updateMany({ where: { tableId: t.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    res.json(tableOut(row));
  } catch (e) { next(e); }
});

tablesRouter.get("/:code", async (req, res, next) => { try { res.json(publicTable(await activeTable(req.params.code))); } catch (e) { next(e); } });

guestRouter.post("/", async (req, res, next) => {
  try {
    const code = req.body?.tableCode;
    if (typeof code !== "string" || !code) throw new ApiError(400, "VALIDATION_ERROR", "tableCode is required");
    const t = await activeTable(code);
    const id = randomUUID();
    await prisma.guestSession.create({ data: { id, tableId: t.id, expiresAt: new Date(Date.now() + GUEST_HOURS * 3600_000) } });
    const token = jwt.sign({ sub: id, jti: id, typ: "guest" }, config.jwtSecret(), { expiresIn: `${GUEST_HOURS}h` });
    res.status(201).json({ token, ...publicTable(t) });
  } catch (e) { next(e); }
});