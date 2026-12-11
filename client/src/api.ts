export type Topping = { id: string; name: string; priceCents: number; imageKey: string };
export type Drink = { id: string; name: string; priceCents: number; imageKey: string };
export type Menu = { shop: { id: string; name: string }; memberDiscountPercent?: number; categories: { name: string; items: Drink[] }[]; toppings: Topping[] };
export type OrderLine = { id?: string; imageKey?: string; menuItemId: string; itemName: string; unitPriceCents: number; quantity: number; note: string | null; sweetness?: number; toppings: { toppingId: string; toppingName: string; priceCents: number; imageKey?: string }[]; lineTotalCents: number };
export type Order = { id: string; status: string; paymentStatus: string; totalCents: number; subtotalCents?: number; discountCents?: number; promotionCents?: number; pointsRedeemed?: number; pointsEarned?: number; callName: string | null; rejectionReason?: string | null; preparingAt?: string | null; servedAt?: string | null; paidAt?: string | null; cancelledAt?: string | null; shop: { id?: string; name: string }; table: { label: string }; createdAt: string; items: OrderLine[] };
export type User = { id: string; fullName: string; role: "MEMBER" | "OPERATOR"; shopId: string | null; shopName?: string | null; points?: number };
export type RewardHistory = { id: string; createdAt: string; totalCents: number; discountCents: number; pointsEarned: number; pointsRedeemed: number };
export type Rewards = { points: number; redemptionRate: number; history: RewardHistory[] };

type Session = { token: string; kind: "guest" | "user" } | null;
let session: Session = JSON.parse(sessionStorage.getItem("session") || "null");
export const getSession = () => session;
export const setSession = (s: Session) => { session = s; s ? sessionStorage.setItem("session", JSON.stringify(s)) : sessionStorage.removeItem("session"); };
export const baht = (c: number) => `฿${(c / 100).toFixed(c % 100 ? 2 : 0)}`;

export class ApiError extends Error { constructor(public status: number, public code: string, message: string) { super(message); } }

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init.method ?? "GET",
    headers: { "Content-Type": "application/json", ...(session ? { Authorization: `Bearer ${session.token}` } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data?.error?.code ?? "ERROR", data?.error?.message ?? `Request failed (${res.status})`);
  return data as T;
}export type ManagedDrink = { id: string; name: string; category: string; priceCents: number; imageKey: string; available: boolean };
export type ManagedTopping = { id: string; name: string; priceCents: number; imageKey: string; available: boolean };
export type ManagedTable = { id: string; label: string; code: string; active: boolean };
export type DailyReport = { date: string; ordersCount: number; paidOrders: number; paidRevenueCents: number; topItems: { name: string; quantity: number }[] };
export type ReadyBoardData = { shop: { id: string; name: string }; ready: { callName: string | null; tableLabel: string; servedAt: string }[] };
/** Today's date in Asia/Bangkok as YYYY-MM-DD (the server's shop day, BR-25). */
export const bangkokToday = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);