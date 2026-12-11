import { useEffect, useState } from "react";
import { api, ApiError, baht, bangkokToday, getSession, setSession, type DailyReport, type ManagedDrink, type ManagedTable, type ManagedTopping, type Menu, type Order, type ReadyBoardData, type Rewards, type User } from "./api";
import Customizer, { type Config } from "./Customizer";
import Cup from "./Cup";

export const STAFF_REFRESH_MS = 10_000;
export const ORDER_REFRESH_MS = 10_000;
export const READY_REFRESH_MS = 10_000;
const Err = ({ msg }: { msg: string }) => (msg ? <p role="alert" style={{ color: "#b00020" }}>{msg}</p> : null);
type Shell = { shop: string; table: string };

function Login({ staff, onDone }: { staff: boolean; onDone: (u: User) => void }) {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    try { const r = await api<{ token: string; user: User }>("/auth/login", { method: "POST", body: { email, password } }); setSession({ token: r.token, kind: "user" }); onDone(r.user); }
    catch (x) { setErr((x as Error).message); }
  }
  return (<form onSubmit={submit} className="card login" >
    <h3>{staff ? "Staff sign in" : "Member sign in (points & promotions)"}</h3>
    <label>Email<br /><input aria-label="email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: "100%" }} /></label><br />
    <label>Password<br /><input aria-label="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ width: "100%" }} /></label><br /><br />
    <button className="btn" type="submit">Sign in</button><Err msg={err} /></form>);
}

type CardActions = { onAccept?: () => void; onReject?: () => void; onStatus?: (s: "PREPARING" | "SERVED") => void; onPay?: () => void; onCancel?: () => void; onOpen?: () => void };
function OrderCard({ o, onAccept, onReject, onStatus, onPay, onCancel, onOpen }: { o: Order } & CardActions) {
  const payable = ["ACCEPTED", "PREPARING", "SERVED"].includes(o.status) && o.paymentStatus === "PENDING";
  return (<div className="card" data-testid={`order-${o.id}`}>
    <b>{o.callName ? `“${o.callName}” · ` : ""}Table {o.table.label}</b> · {o.shop.name} · <b data-testid="status">{o.status}</b> · {baht(o.totalCents)}{" "}
    {o.paymentStatus === "PAID" && <span className="paid-badge">Paid</span>}{" "}
    {o.promotionCents ? <small className="order-reward">Member promotion −{baht(o.promotionCents)}</small> : null}{" "}
    {o.discountCents ? <small className="order-reward">Saved {baht(o.discountCents)} · used {o.pointsRedeemed} points{ o.pointsEarned ? ` · earned ${o.pointsEarned}` : ""}</small> : o.pointsEarned ? <small className="order-reward">Earned {o.pointsEarned} points</small> : null}
    {onOpen && <a href="#" onClick={(e) => { e.preventDefault(); onOpen(); }}>details</a>}
    <ul className="order-lines">{o.items.map((l) => (<li key={l.id ?? l.menuItemId}>{l.imageKey && <span className="line-pic" data-testid="line-pic"><Cup height={64} drinkKey={l.imageKey} toppings={l.toppings.map((t) => t.imageKey ?? "")} sweetness={l.sweetness} /></span>}<span>{l.quantity}× {l.itemName}{l.sweetness !== undefined ? ` · ${l.sweetness}% sweet` : ""}{l.toppings.length ? ` + ${l.toppings.map((t) => t.toppingName).join(", ")}` : ""}{l.note ? ` (${l.note})` : ""} — {baht(l.lineTotalCents)}</span></li>))}</ul>
    {o.status === "REJECTED" && <p className="err" data-testid="rejection">Rejected by the shop: {o.rejectionReason}</p>}
    {o.status === "CANCELLED" && <p className="err">{onAccept ? "Cancelled by the customer." : "You cancelled this order."}</p>}
    <div className="card-actions">
      {onAccept && o.status === "PLACED" && <button className="btn" onClick={onAccept}>Accept</button>}
      {onReject && o.status === "PLACED" && <button onClick={onReject}>Reject</button>}
      {onStatus && o.status === "ACCEPTED" && <button className="btn" onClick={() => onStatus("PREPARING")}>Start preparing</button>}
      {onStatus && o.status === "PREPARING" && <button className="btn" onClick={() => onStatus("SERVED")}>Served</button>}
      {onPay && payable && <button className="btn ghost" onClick={onPay}>Mark paid</button>}
      {onCancel && o.status === "PLACED" && <button className="btn ghost" onClick={onCancel}>Cancel order</button>}
    </div></div>);
}

export function Orders({ staff, onOpen }: { staff: boolean; onOpen: (id: string) => void }) {
  const [orders, setOrders] = useState<Order[] | null>(null); const [err, setErr] = useState("");
  const load = () => api<Order[]>("/orders").then(setOrders).catch((e) => setErr(e.message));
  useEffect(() => {
    load();
    if (!staff) return;
    const timer = setInterval(load, STAFF_REFRESH_MS); // issue #1: new orders appear without a reload
    return () => clearInterval(timer);
  }, [staff]);
  // Lab 7 CR-01: reject needs a 3..100 character reason (checked again by the server, BR-18)
  async function reject(id: string) {
    const reason = window.prompt("Reason for rejecting this order (3-100 characters)");
    if (reason === null) return;
    setErr(""); try { await api(`/orders/${id}/reject`, { method: "POST", body: { reason } }); await load(); } catch (x) { setErr((x as Error).message); }
  }
  const act = async (path: string, body?: unknown) => { setErr(""); try { await api(path, { method: "POST", body }); await load(); } catch (x) { setErr((x as Error).message); } };
  const accept = (id: string) => act(`/orders/${id}/accept`);
  if (!orders) return <><Err msg={err} /><p>Loading orders…</p></>;
  return (<div><h2>{staff ? "Incoming orders" : "My orders"} {staff && <button onClick={() => load()}>Refresh</button>}</h2><Err msg={err} />
    {orders.length === 0 && <p>No orders yet.</p>}
    {orders.map((o) => <OrderCard key={o.id} o={o} onOpen={staff ? undefined : () => onOpen(o.id)} onAccept={staff ? () => accept(o.id) : undefined} onReject={staff ? () => reject(o.id) : undefined}
      onStatus={staff ? (s) => act(`/orders/${o.id}/status`, { status: s }) : undefined} onPay={staff ? () => act(`/orders/${o.id}/pay`) : undefined} />)}</div>);
}

export function OrderDetail({ id, onBack, onAddMore, onEdit }: { id: string; onBack: () => void; onAddMore?: (id: string) => void; onEdit?: (id: string) => void }) {
  const [o, setO] = useState<Order | null>(null); const [err, setErr] = useState("");
  useEffect(() => {
    let stopped = false; let timer: ReturnType<typeof setInterval> | undefined;
    const load = () => api<Order>(`/orders/${id}`).then((x) => {
      if (stopped) return;
      setO(x);
      if (x.status !== "PLACED" && timer) { clearInterval(timer); timer = undefined; } // issue #5: stop once the status has moved on
    }).catch((e) => { if (stopped) return; setErr(e.message); if (timer) { clearInterval(timer); timer = undefined; } }); // an error (e.g. 404) ends polling
    load();
    timer = setInterval(load, ORDER_REFRESH_MS);
    return () => { stopped = true; if (timer) clearInterval(timer); };
  }, [id]);
  // F-09 (BR-22): the customer cancels their own PLACED order after a confirm step; the server checks again
  async function cancel() {
    if (!window.confirm("Cancel this order?")) return;
    setErr(""); try { setO(await api<Order>(`/orders/${id}/cancel`, { method: "POST" })); } catch (x) { setErr((x as Error).message); }
  }
  return (<div><button onClick={onBack}>← Back</button><h2>Order</h2><Err msg={err} />
    {o && <><OrderCard o={o} onCancel={cancel} />
      {o.status === "PLACED" && <div className="card-actions">
        {onEdit && <button className="btn" onClick={() => onEdit(o.id)}>Edit order</button>}
        {onAddMore && <button className="btn ghost" onClick={() => onAddMore(o.id)}>Add more drinks</button>}</div>}
      <p data-testid="server-total"><b>Total (computed by server): {baht(o.totalCents)}</b> · Payment: {o.paymentStatus}</p></>}</div>);
}

export function MemberRewards() {
  const [rewards, setRewards] = useState<Rewards | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { let active = true; api<Rewards>("/auth/rewards").then((r) => { if (active) setRewards(r); }).catch((e) => { if (active) setErr((e as Error).message); }); return () => { active = false; }; }, []);
  return <section className="card rewards-card" aria-label="Member rewards">
    <div className="rewards-head"><div><h3>My rewards</h3><p>Earn 1 point for every ฿10 you spend.</p></div><strong className="points-balance">{rewards ? `${rewards.points} points` : "Loading points…"}</strong></div>
    <p className="reward-rate">100 points = ฿10 off</p>
    {err && <Err msg={err} />}
    {rewards?.history.length ? <div><b>Recent rewards</b><ul className="reward-history">{rewards.history.map((h) => <li key={h.id}>{new Date(h.createdAt).toLocaleDateString()} · Earned {h.pointsEarned} points{h.pointsRedeemed ? ` · used ${h.pointsRedeemed} points · saved ${baht(h.discountCents)}` : ""}</li>)}</ul></div> : rewards && <p>No reward activity yet. Place an order to start earning.</p>}
  </section>;
}

/** CR-02 F-21 (FR-24, BR-30): change or remove drinks of a PLACED order in the same cup customizer. The server re-checks everything. */
export function EditOrder({ id, onDone, tableCode }: { id: string; onDone: () => void; tableCode?: string | null }) {
  const [o, setO] = useState<Order | null>(null); const [menu, setMenu] = useState<Menu | null>(null);
  const [editing, setEditing] = useState<string | null>(null); const [err, setErr] = useState("");
  useEffect(() => {
    api<Order>(`/orders/${id}`).then(setO).catch((e) => setErr(e.message));
    api<Menu>(`/menu${getSession()?.kind === "user" && tableCode ? `?tableCode=${tableCode}` : ""}`).then(setMenu).catch((e) => setErr(e.message));
  }, [id]);
  if (!o || !menu) return <><Err msg={err} /><p>Loading…</p></>;
  const drinks = menu.categories.flatMap((c) => c.items);
  const line = o.items.find((l) => l.id === editing);
  const save = async (lineId: string, c: Config) => {
    setErr("");
    try { setO(await api<Order>(`/orders/${id}/items/${lineId}`, { method: "PATCH", body: { quantity: c.quantity, toppingIds: c.toppingIds, sweetness: c.sweetness, note: c.note || null } })); setEditing(null); }
    catch (x) { setErr((x as Error).message); }
  };
  const remove = async (lineId: string, name: string) => {
    if (!window.confirm(`Remove ${name} from the order?`)) return;
    setErr(""); try { setO(await api<Order>(`/orders/${id}/items/${lineId}`, { method: "DELETE" })); } catch (x) { setErr((x as Error).message); }
  };
  if (o.status !== "PLACED") return <div><h2>Edit order</h2><p>The shop has already taken this order ({o.status}), so it can no longer be changed.</p><button className="btn" onClick={onDone}>Back to the order</button></div>;
  return (<div><h2>Edit order</h2><p><small>Tap Change to open the cup again. You can edit until the shop accepts the order.</small></p><Err msg={err} />
    {line && <Customizer key={line.id} saveLabel="Save changes" toppings={menu.toppings}
      drink={drinks.find((d) => d.id === line.menuItemId) ?? { id: line.menuItemId, name: line.itemName, priceCents: line.unitPriceCents, imageKey: line.imageKey ?? "" }}
      initial={{ drink: drinks.find((d) => d.id === line.menuItemId)!, quantity: line.quantity, toppingIds: line.toppings.map((t) => t.toppingId), note: line.note ?? "", sweetness: line.sweetness ?? 100 }}
      onClose={() => setEditing(null)} onAdd={(c) => save(line.id!, c)} />}
    <div className="edit-lines">{o.items.map((l) => (
      <div key={l.id} className="card edit-line" data-testid={`edit-line-${l.id}`}>
        <Cup height={110} drinkKey={l.imageKey ?? ""} toppings={l.toppings.map((t) => t.imageKey ?? "")} sweetness={l.sweetness} />
        <div className="edit-info"><b>{l.quantity}× {l.itemName}</b><br /><small>{l.sweetness ?? 100}% sweet{l.toppings.length ? ` · ${l.toppings.map((t) => t.toppingName).join(", ")}` : ""}{l.note ? ` · ${l.note}` : ""}</small><br />{baht(l.lineTotalCents)}
          <div className="card-actions"><button className="btn" onClick={() => setEditing(l.id!)}>Change</button>{o.items.length > 1 && <button className="btn ghost" onClick={() => remove(l.id!, l.itemName)}>Remove</button>}</div></div>
      </div>))}</div>
    <p data-testid="server-total"><b>Total (computed by server): {baht(o.totalCents)}</b></p>
    <button className="btn" onClick={onDone}>Done</button></div>);
}

/** F-18 (FR-20): public ready board for a shop, e.g. on a screen at the counter. Refreshes every 10 s. */
export function ReadyBoard({ shopId }: { shopId: string }) {
  const [data, setData] = useState<ReadyBoardData | null>(null); const [err, setErr] = useState("");
  useEffect(() => {
    let alive = true;
    const load = () => api<ReadyBoardData>(`/shops/${encodeURIComponent(shopId)}/ready`).then((d) => { if (alive) { setData(d); setErr(""); } }).catch((e) => { if (alive) setErr(e.message); });
    load(); const t = setInterval(load, READY_REFRESH_MS);
    return () => { alive = false; clearInterval(t); };
  }, [shopId]);
  return (<div className="ready-board"><h2>{data?.shop.name ?? "Orders"} · Ready to pick up</h2><Err msg={err} />
    {data && data.ready.length === 0 && <p>Nothing ready yet.</p>}
    <ul className="ready-list">{data?.ready.map((r, i) => (<li key={i} className="ready-item">{r.callName ? <><b className="ready-name">{r.callName}</b> <small>Table {r.tableLabel}</small></> : <b className="ready-name">Table {r.tableLabel}</b>}</li>))}</ul></div>);
}

const toCents = (s: string) => Math.round(Number(s) * 100);

/** F-10 (FR-12) and F-17 (FR-18): the operator edits the shop's drinks, toppings and member promotion. */
export function StaffMenu() {
  const [items, setItems] = useState<ManagedDrink[]>([]); const [toppings, setToppings] = useState<ManagedTopping[]>([]);
  const [err, setErr] = useState(""); const [ok, setOk] = useState("");
  const [nd, setNd] = useState({ name: "", category: "", price: "" }); const [nt, setNt] = useState({ name: "", price: "" });
  const [percent, setPercent] = useState("0");
  const load = () => api<{ items: ManagedDrink[]; toppings: ManagedTopping[] }>("/menu/manage").then((r) => { setItems(r.items ?? []); setToppings(r.toppings ?? []); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); api<Menu>("/menu").then((m) => setPercent(String(m.memberDiscountPercent ?? 0))).catch(() => {}); }, []);
  const run = async (f: () => Promise<unknown>, msg = "") => { setErr(""); setOk(""); try { await f(); setOk(msg); await load(); } catch (x) { setErr((x as Error).message); } };
  const patchItem = (kind: "items" | "toppings", id: string, body: object) => run(() => api(`/menu/${kind}/${id}`, { method: "PATCH", body }));
  const editPrice = (kind: "items" | "toppings", id: string, name: string, cents: number) => {
    const v = window.prompt(`New price for ${name} (THB)`, String(cents / 100)); if (v !== null) patchItem(kind, id, { priceCents: toCents(v) });
  };
  return (<div><h2>Menu</h2><Err msg={err} />{ok && <p className="ok">{ok}</p>}
    <div className="card"><h3>Member promotion</h3><p><small>Signed-in members get this percent off every order (0 = off, max 50). Guests do not.</small></p>
      <label>Percent <input aria-label="member discount percent" type="number" min={0} max={50} value={percent} onChange={(e) => setPercent(e.target.value)} className="qty" /></label>{" "}
      <button className="btn" onClick={() => run(() => api("/shop/promotion", { method: "PUT", body: { memberDiscountPercent: Number(percent) } }), "Promotion saved")}>Save promotion</button></div>
    <div className="card"><h3>Drinks</h3>
      <table className="manage"><tbody>{items.map((i) => (<tr key={i.id} className={i.available ? "" : "off"}>
        <td>{i.name}</td><td><small>{i.category}</small></td><td>{baht(i.priceCents)} <button className="link" onClick={() => editPrice("items", i.id, i.name, i.priceCents)}>edit</button></td>
        <td><label><input type="checkbox" aria-label={`available ${i.name}`} checked={i.available} onChange={() => patchItem("items", i.id, { available: !i.available })} /> on sale</label></td></tr>))}</tbody></table>
      <form className="add-row" onSubmit={(e) => { e.preventDefault(); run(() => api("/menu/items", { method: "POST", body: { name: nd.name, category: nd.category, priceCents: toCents(nd.price) } }).then(() => setNd({ name: "", category: "", price: "" })), "Drink added"); }}>
        <input aria-label="new drink name" placeholder="Name" value={nd.name} onChange={(e) => setNd({ ...nd, name: e.target.value })} />
        <input aria-label="new drink category" placeholder="Category" value={nd.category} onChange={(e) => setNd({ ...nd, category: e.target.value })} />
        <input aria-label="new drink price" placeholder="Price THB" inputMode="decimal" value={nd.price} onChange={(e) => setNd({ ...nd, price: e.target.value })} className="qty" />
        <button className="btn" type="submit">Add drink</button></form></div>
    <div className="card"><h3>Toppings</h3>
      <table className="manage"><tbody>{toppings.map((t) => (<tr key={t.id} className={t.available ? "" : "off"}>
        <td>{t.name}</td><td>{baht(t.priceCents)} <button className="link" onClick={() => editPrice("toppings", t.id, t.name, t.priceCents)}>edit</button></td>
        <td><label><input type="checkbox" aria-label={`available ${t.name}`} checked={t.available} onChange={() => patchItem("toppings", t.id, { available: !t.available })} /> on sale</label></td></tr>))}</tbody></table>
      <form className="add-row" onSubmit={(e) => { e.preventDefault(); run(() => api("/menu/toppings", { method: "POST", body: { name: nt.name, priceCents: toCents(nt.price) } }).then(() => setNt({ name: "", price: "" })), "Topping added"); }}>
        <input aria-label="new topping name" placeholder="Name" value={nt.name} onChange={(e) => setNt({ ...nt, name: e.target.value })} />
        <input aria-label="new topping price" placeholder="Price THB" inputMode="decimal" value={nt.price} onChange={(e) => setNt({ ...nt, price: e.target.value })} className="qty" />
        <button className="btn" type="submit">Add topping</button></form></div></div>);
}

/** F-11 (FR-13): tables and their QR links. A new code makes the old QR stop working. */
export function StaffTables() {
  const [tables, setTables] = useState<ManagedTable[]>([]); const [label, setLabel] = useState(""); const [err, setErr] = useState("");
  const load = () => api<ManagedTable[]>("/tables/manage").then((t) => setTables(Array.isArray(t) ? t : [])).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const run = async (f: () => Promise<unknown>) => { setErr(""); try { await f(); await load(); } catch (x) { setErr((x as Error).message); } };
  const link = (code: string) => `${window.location.origin}/t/${encodeURIComponent(code)}`;
  return (<div><h2>Tables and QR codes</h2><Err msg={err} />
    <div className="card"><table className="manage"><tbody>{tables.map((t) => (<tr key={t.id} className={t.active ? "" : "off"}>
      <td><b>{t.label}</b></td><td><a href={link(t.code)} target="_blank" rel="noreferrer"><small>{link(t.code)}</small></a></td>
      <td><label><input type="checkbox" aria-label={`active ${t.label}`} checked={t.active} onChange={() => run(() => api(`/tables/${t.id}`, { method: "PATCH", body: { active: !t.active } }))} /> active</label></td>
      <td><button onClick={() => { if (window.confirm(`Make a new code for ${t.label}? The old QR will stop working.`)) run(() => api(`/tables/${t.id}/regenerate-code`, { method: "POST" })); }}>New code</button></td></tr>))}</tbody></table>
      <form className="add-row" onSubmit={(e) => { e.preventDefault(); run(() => api("/tables", { method: "POST", body: { label } }).then(() => setLabel(""))); }}>
        <input aria-label="new table label" placeholder="Label, e.g. SE-4" maxLength={10} value={label} onChange={(e) => setLabel(e.target.value)} />
        <button className="btn" type="submit">Add table</button></form></div></div>);
}

/** F-12 (FR-14): daily sales summary for the operator's shop (Asia/Bangkok day). */
export function StaffToday() {
  const [date, setDate] = useState(bangkokToday()); const [r, setR] = useState<DailyReport | null>(null); const [err, setErr] = useState("");
  useEffect(() => { setErr(""); api<DailyReport>(`/reports/daily?date=${date}`).then(setR).catch((e) => setErr(e.message)); }, [date]);
  return (<div><h2>Sales summary</h2><label>Day <input type="date" aria-label="report date" value={date} onChange={(e) => setDate(e.target.value)} /></label><Err msg={err} />
    {r && <div className="card stats">
      <div><small>Orders</small><b data-testid="orders-count">{r.ordersCount}</b></div>
      <div><small>Paid orders</small><b data-testid="paid-orders">{r.paidOrders}</b></div>
      <div><small>Paid revenue</small><b data-testid="paid-revenue">{baht(r.paidRevenueCents)}</b></div>
      <div className="top"><small>Top drinks</small>{r.topItems.length ? <ol>{r.topItems.map((t) => <li key={t.name}>{t.name} · {t.quantity}</li>)}</ol> : <p>No orders this day.</p>}</div>
    </div>}</div>);
}

function MenuView({ tableCode, onPlaced, addTo }: { tableCode: string | null; onPlaced: (id: string) => void; addTo?: string | null }) {
  const [menu, setMenu] = useState<Menu | null>(null); const [err, setErr] = useState("");
  const [editing, setEditing] = useState<string | null>(null); const [cart, setCart] = useState<Config[]>([]); const [callName, setCallName] = useState("");
  const [rewards, setRewards] = useState<Rewards | null>(null); const [redeemPoints, setRedeemPoints] = useState(false);
  useEffect(() => { if (getSession()?.kind === "user") api<Rewards>("/auth/rewards").then(setRewards).catch(() => setRewards(null)); else setRewards(null); }, []);
  useEffect(() => { api<Menu>(`/menu${getSession()?.kind === "user" && tableCode ? `?tableCode=${tableCode}` : ""}`).then(setMenu).catch((e) => setErr(e.message)); }, [tableCode]);
  if (!menu) return <><Err msg={err} /><p>Loading menu…</p></>;
  const tById = new Map(menu.toppings.map((t) => [t.id, t]));
  const lineTotal = (c: Config) => (c.drink.priceCents + c.toppingIds.reduce((s, id) => s + (tById.get(id)?.priceCents ?? 0), 0)) * c.quantity;
  const estimate = cart.reduce((s, c) => s + lineTotal(c), 0);
  const pointsRedeemedPreview = redeemPoints && rewards ? Math.min(rewards.points, Math.floor(estimate / 10)) : 0;
  const discountPreview = pointsRedeemedPreview * 10;
  const drinks = menu.categories.flatMap((c) => c.items);
  async function place() {
    setErr("");
    try {
      const items = cart.map((c) => ({ menuItemId: c.drink.id, quantity: c.quantity, toppingIds: c.toppingIds, note: c.note || undefined, sweetness: c.sweetness }));
      // F-13: add the cart to an open (PLACED) order instead of placing a new one
      if (addTo) { await api<Order>(`/orders/${addTo}/items`, { method: "POST", body: { items } }); setCart([]); onPlaced(addTo); return; }
      const body = { tableCode: getSession()?.kind === "user" ? tableCode : undefined, callName: callName || undefined, redeemPoints, items };
      const o = await api<Order>("/orders", { method: "POST", body }); setCart([]); onPlaced(o.id);
    } catch (x) { setErr((x as ApiError).message); }
  }
  const editDrink = drinks.find((d) => d.id === editing);
  const promo = getSession()?.kind === "user" ? menu.memberDiscountPercent ?? 0 : 0;
  return (<div><h2>{menu.shop.name} menu</h2>
    {addTo && <p className="card">Adding drinks to your open order. The shop has not accepted it yet.</p>}
    {promo > 0 && <p className="promo-banner">Member promotion: {promo}% off your order</p>}
    {editDrink && <Customizer key={editDrink.id} drink={editDrink} toppings={menu.toppings} initial={cart.find((c) => c.drink.id === editDrink.id)}
      onClose={() => setEditing(null)} onAdd={(c) => { setCart([...cart.filter((x) => x.drink.id !== c.drink.id), c]); setEditing(null); }} />}
    {menu.categories.length === 0 && <p>No drinks available right now.</p>}
    {menu.categories.map((cat) => (<section key={cat.name} className="menu-section"><h3 className="menu-cat">{cat.name}</h3>
      <div className="menu-grid">{cat.items.map((d) => (
        <button key={d.id} className="drink-card" onClick={() => setEditing(d.id)} aria-label={`drink ${d.name}`}>
          <span className="drink-pic"><Cup height={122} drinkKey={d.imageKey} toppings={cart.find((c) => c.drink.id === d.id)?.toppingIds.map((id) => tById.get(id)!.imageKey) ?? []} /></span>
          <span className="drink-name">{d.name}</span><b className="drink-price">{baht(d.priceCents)}</b></button>))}</div></section>))}
    <div className="card"><h3>Cart</h3>{cart.length === 0 && <p>Your cart is empty. Tap a drink.</p>}
      {cart.map((c) => (<div key={c.drink.id} className="cart-line"><span className="line-pic"><Cup height={56} drinkKey={c.drink.imageKey} toppings={c.toppingIds.map((id) => tById.get(id)?.imageKey ?? "")} sweetness={c.sweetness} /></span><span>{c.quantity}× {c.drink.name} · {c.sweetness}% sweet{c.toppingIds.length ? ` + ${c.toppingIds.map((id) => tById.get(id)?.name).join(", ")}` : ""} — {baht(lineTotal(c))}{" "}
        <a href="#" onClick={(e) => { e.preventDefault(); setCart(cart.filter((x) => x !== c)); }}>remove</a></span></div>))}
      {!addTo && <p><label>Name for calling you <input aria-label="call name" maxLength={20} value={callName} onChange={(e) => setCallName(e.target.value)} placeholder="e.g. Mint" /></label></p>}
      <p>Estimated subtotal: <b>{baht(estimate)}</b> <small>(the server computes the final price)</small></p>
      {!addTo && getSession()?.kind === "user" && rewards && <div className="redeem-box"><label><input type="checkbox" aria-label="Use reward points" disabled={rewards.points === 0 || estimate === 0} checked={redeemPoints} onChange={(e) => setRedeemPoints(e.target.checked)} /> Use points ({rewards.points} available)</label><small>100 points = ฿10 off. Discount applies to this order only.</small>{redeemPoints && <p className="redeem-preview">Using {pointsRedeemedPreview} points · discount −{baht(discountPreview)} · total {baht(Math.max(0, estimate - discountPreview))}</p>}</div>}
      <button className="btn" disabled={cart.length === 0} onClick={place}>{addTo ? "Add to my order" : "Place order"}</button><Err msg={err} /></div></div>);
}

export default function App() {
  const path = window.location.pathname;
  const qrCode = path.startsWith("/t/") ? decodeURIComponent(path.slice(3)) : null;
  const staffPage = path.startsWith("/staff");
  const readyShop = path.startsWith("/ready/") ? decodeURIComponent(path.slice(7)) : null;
  const [staffTab, setStaffTab] = useState<"orders" | "menu" | "tables" | "today">("orders");
  const [tableCode, setTableCode] = useState<string | null>(qrCode ?? sessionStorage.getItem("tableCode"));
  const [shell, setShell] = useState<Shell | null>(null); const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<"menu" | "orders" | "login" | { order: string } | { add: string } | { edit: string }>(staffPage ? "orders" : "menu");
  const [, rerender] = useState(0); const [err, setErr] = useState(""); const [ready, setReady] = useState(false); const [invalidQr, setInvalidQr] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        if (qrCode) {
          const t = await api<{ shop: { name: string }; table: { label: string } }>(`/tables/${encodeURIComponent(qrCode)}`);
          setShell({ shop: t.shop.name, table: t.table.label });
          // DEF-SE-01: a guest session is bound to the table it was created for. A different table link must not reuse it.
          if (getSession()?.kind === "guest" && sessionStorage.getItem("tableCode") !== qrCode) setSession(null);
          sessionStorage.setItem("tableCode", qrCode);
          if (!getSession()) { const g = await api<{ token: string }>("/guest-sessions", { method: "POST", body: { tableCode: qrCode } }); setSession({ token: g.token, kind: "guest" }); }
        }
        if (getSession()?.kind === "user") {
          try { setUser(await api<User>("/auth/me")); }
          catch (e) {
            // A saved member login that the server no longer accepts: drop it and, on a table link, carry on as a guest.
            if (!(e instanceof ApiError && e.status === 401)) throw e;
            setSession(null);
            if (qrCode) { const g = await api<{ token: string }>("/guest-sessions", { method: "POST", body: { tableCode: qrCode } }); setSession({ token: g.token, kind: "guest" }); }
          }
        }
      } catch (e) {
        // issue #6: a bad or inactive table code is a normal situation, not a crash. No guest session is created for it.
        if (qrCode && e instanceof ApiError && e.status === 404) { setInvalidQr(true); setReady(true); return; }
        if (!(e instanceof ApiError && e.status === 401)) setErr((e as Error).message); setSession(null);
      }
      setReady(true);
    })();
  }, []);

  async function logout() {
    try { await api("/auth/logout", { method: "POST" }); } catch { /* already invalid or the request was aborted: still sign out locally */ }
    setSession(null); setUser(null); setView(staffPage ? "orders" : "menu");
    // DEF-SE-02: on a table page, go back to a guest session so the menu and "Member sign in" keep working.
    if (!staffPage && tableCode) {
      try { const g = await api<{ token: string }>("/guest-sessions", { method: "POST", body: { tableCode } }); setSession({ token: g.token, kind: "guest" }); } catch { /* the table link is no longer valid: stay signed out */ }
      rerender((n) => n + 1);
    }
  }
  if (readyShop) return <div className="app"><ReadyBoard shopId={readyShop} /></div>; // F-18: public, no sign in
  if (!ready) return <p>Loading…</p>;
  const staff = user?.role === "OPERATOR";
  return (<div className="app">
    <header className="topbar">
      <h1 className="brand"><svg className="brand-logo" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#F2B300" /><path d="M7 8h10l-1.2 9a2 2 0 0 1-2 1.7h-3.6a2 2 0 0 1-2-1.7z" fill="#2f2200" /><path d="M13.5 3.5l1 4" stroke="#2f2200" strokeWidth="1.6" strokeLinecap="round" /></svg><span>{(!staffPage && shell?.shop) || user?.shopName || "Slow Express"}{shell && !staffPage ? <span className="brand-table"> · Table {shell.table}</span> : ""}</span></h1>
      <span className="who">{user ? <>{user.fullName} ({user.role}) <button className="btn ghost" onClick={logout}>Logout</button></> : !staffPage && <button className="btn ghost" onClick={() => setView("login")}>Member sign in</button>}</span></header>
    <Err msg={err} />
    {!staffPage && user?.role === "MEMBER" && <MemberRewards key={typeof view === "object" ? JSON.stringify(view) : view} />}
    {invalidQr && <div role="alert" className="card"><h2 style={{ marginTop: 0 }}>This QR code is not valid</h2>
      <p>It may be damaged or switched off. Please ask the staff for help, or scan the code on another table.</p></div>}
    {staffPage && !staff && <Login staff onDone={(u) => { setUser(u); setView("orders"); }} />}
    {staffPage && staff && <>
      <nav className="tabs">{(["orders", "menu", "tables", "today"] as const).map((t) => (
        <button key={t} className={staffTab === t ? "tab on" : "tab"} aria-current={staffTab === t ? "page" : undefined} onClick={() => setStaffTab(t)}>{{ orders: "Orders", menu: "Menu", tables: "Tables", today: "Today" }[t]}</button>))}
        {user?.shopId && <a className="tab" href={`/ready/${user.shopId}`} target="_blank" rel="noreferrer">Ready board ↗</a>}</nav>
      {staffTab === "orders" && <Orders staff onOpen={() => {}} />}
      {staffTab === "menu" && <StaffMenu />}
      {staffTab === "tables" && <StaffTables />}
      {staffTab === "today" && <StaffToday />}</>}
    {!staffPage && !invalidQr && !getSession() && <p>Scan a table QR code to start ordering.</p>}
    {!staffPage && !invalidQr && getSession() && <>
      <nav className="tabs"><button className={view === "menu" ? "tab on" : "tab"} aria-current={view === "menu" ? "page" : undefined} onClick={() => setView("menu")}>Menu</button><button className={view === "orders" ? "tab on" : "tab"} aria-current={view === "orders" ? "page" : undefined} onClick={() => setView("orders")}>My orders</button></nav>
      {view === "login" && <Login staff={false} onDone={(u) => { setUser(u); setView("menu"); }} />}
      {view === "menu" && <MenuView tableCode={tableCode} onPlaced={(id) => setView({ order: id })} />}
      {typeof view === "object" && "add" in view && <MenuView key={view.add} tableCode={tableCode} addTo={view.add} onPlaced={(id) => setView({ order: id })} />}
      {view === "orders" && <Orders staff={false} onOpen={(id) => setView({ order: id })} />}
      {typeof view === "object" && "order" in view && <OrderDetail id={view.order} onBack={() => setView("orders")} onAddMore={(id) => setView({ add: id })} onEdit={(id) => setView({ edit: id })} />}
      {typeof view === "object" && "edit" in view && <EditOrder id={view.edit} tableCode={tableCode} onDone={() => setView({ order: view.edit })} />}</>}
  </div>);
}