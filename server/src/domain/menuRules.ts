/** BR-23: menu edit validation (drinks and toppings). Returns the clean patch or an error message. */
type Spec = { name: [number, number]; price: [number, number]; drink: boolean };
const DRINK: Spec = { name: [2, 40], price: [100, 100000], drink: true };
const TOPPING: Spec = { name: [2, 30], price: [0, 10000], drink: false };
export type MenuPatch = { name?: string; category?: string; priceCents?: number; available?: boolean; imageKey?: string };

export function validateMenuBody(b: unknown, kind: "drink" | "topping", create: boolean): { ok: true; value: MenuPatch } | { ok: false; error: string } {
  const s = kind === "drink" ? DRINK : TOPPING;
  if (!b || typeof b !== "object" || Array.isArray(b)) return { ok: false, error: "Body must be an object" };
  const allowed = s.drink ? ["name", "category", "priceCents", "imageKey", "available"] : ["name", "priceCents", "imageKey", "available"];
  const o = b as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!allowed.includes(k)) return { ok: false, error: `Unknown field ${k}` };
  const v: MenuPatch = {};
  if ("name" in o || create) {
    const n = typeof o.name === "string" ? o.name.trim() : "";
    if (n.length < s.name[0] || n.length > s.name[1]) return { ok: false, error: `name must be ${s.name[0]}..${s.name[1]} characters` };
    v.name = n;
  }
  if (s.drink && ("category" in o || create)) {
    const c = typeof o.category === "string" ? o.category.trim() : "";
    if (c.length < 2 || c.length > 30) return { ok: false, error: "category must be 2..30 characters" };
    v.category = c;
  }
  if ("priceCents" in o || create) {
    const p = o.priceCents;
    if (typeof p !== "number" || !Number.isInteger(p) || p < s.price[0] || p > s.price[1]) return { ok: false, error: `priceCents must be an integer ${s.price[0]}..${s.price[1]}` };
    v.priceCents = p;
  }
  if ("available" in o) {
    if (typeof o.available !== "boolean") return { ok: false, error: "available must be true or false" };
    v.available = o.available;
  }
  if ("imageKey" in o) {
    if (typeof o.imageKey !== "string" || !/^[a-z0-9-]{1,40}$/.test(o.imageKey)) return { ok: false, error: "imageKey must be a short slug" };
    v.imageKey = o.imageKey;
  }
  if (!create && Object.keys(v).length === 0) return { ok: false, error: "Nothing to change" };
  return { ok: true, value: v };
}
