import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, act, within } from "@testing-library/react";
import { Orders, OrderDetail, ReadyBoard, StaffMenu } from "./App";

// Sprint 2 UI tests: TEST-52 (AC-52) and the F-10 / F-17 operator menu panel, written before the UI code.
type Call = { url: string; method: string; body: unknown };
let calls: Call[] = [];
function stub(routes: Record<string, unknown>) {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const key = Object.keys(routes).find((k) => `${method} ${url}`.startsWith(k)) ?? Object.keys(routes).find((k) => url.startsWith(k));
    return { ok: true, status: 200, json: async () => (key ? routes[key] : {}) } as Response;
  }));
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const order = (o: object) => ({ id: "o1", status: "PLACED", paymentStatus: "PENDING", totalCents: 4500, callName: "Mint", shop: { name: "Slow Express" }, table: { label: "SE-1" }, createdAt: "",
  items: [{ menuItemId: "d1", itemName: "Thai Milk Tea", unitPriceCents: 4500, quantity: 1, note: null, sweetness: 75, toppings: [], lineTotalCents: 4500 }], ...o });

describe("TEST-52 / AC-52 staff and customer buttons", () => {
  it("staff card shows Start preparing / Served / Mark paid at the right states and calls the API", async () => {
    stub({ "/api/orders": [order({ id: "a", status: "ACCEPTED" }), order({ id: "p", status: "PREPARING", paymentStatus: "PAID" }), order({ id: "s", status: "SERVED" }), order({ id: "x", status: "PLACED" })] });
    render(<Orders staff onOpen={() => {}} />); await flush();
    const a = within(screen.getByTestId("order-a")); const p = within(screen.getByTestId("order-p")); const s = within(screen.getByTestId("order-s")); const x = within(screen.getByTestId("order-x"));
    expect(a.getByText("Start preparing")).toBeTruthy(); expect(a.getByText("Mark paid")).toBeTruthy(); expect(a.queryByText("Served")).toBeNull();
    expect(p.getByText("Served")).toBeTruthy(); expect(p.queryByText("Mark paid")).toBeNull(); expect(p.getByText(/Paid/)).toBeTruthy();
    expect(s.queryByText("Start preparing")).toBeNull(); expect(s.queryByText("Served")).toBeNull(); expect(s.getByText("Mark paid")).toBeTruthy();
    expect(x.queryByText("Mark paid")).toBeNull(); expect(x.getByText("Accept")).toBeTruthy();
    await act(async () => { fireEvent.click(a.getByText("Start preparing")); });
    expect(calls.find((c) => c.method === "POST")).toEqual({ url: "/api/orders/a/status", method: "POST", body: { status: "PREPARING" } });
    await act(async () => { fireEvent.click(s.getByText("Mark paid")); });
    expect(calls.filter((c) => c.method === "POST").map((c) => c.url)).toContain("/api/orders/s/pay");
  });
  it("customer can cancel a PLACED order after confirming, and not other states", async () => {
    stub({ "/api/orders/o1": order({}) });
    vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<OrderDetail id="o1" onBack={() => {}} />); await flush();
    await act(async () => { fireEvent.click(screen.getByText("Cancel order")); });
    expect(calls.some((c) => c.url === "/api/orders/o1/cancel")).toBe(false);
    await act(async () => { fireEvent.click(screen.getByText("Cancel order")); });
    expect(calls.some((c) => c.url === "/api/orders/o1/cancel" && c.method === "POST")).toBe(true);
    cleanup(); stub({ "/api/orders/o1": order({ status: "ACCEPTED" }) });
    render(<OrderDetail id="o1" onBack={() => {}} />); await flush();
    expect(screen.queryByText("Cancel order")).toBeNull();
  });
  it("ready board lists the call names from the public endpoint", async () => {
    stub({ "/api/shops/s1/ready": { shop: { id: "s1", name: "Slow Express" }, ready: [{ callName: "Mint", tableLabel: "SE-1", servedAt: "" }, { callName: null, tableLabel: "SE-2", servedAt: "" }] } });
    render(<ReadyBoard shopId="s1" />); await flush();
    expect(screen.getByText("Mint")).toBeTruthy(); expect(screen.getByText(/Table SE-2/)).toBeTruthy();
    expect(calls[0].url).toBe("/api/shops/s1/ready");
  });
});

describe("F-10 / F-17 staff menu panel", () => {
  it("menu panel lists items incl. unavailable, toggles availability and adds a drink", async () => {
    stub({ "/api/menu/manage": { items: [{ id: "d1", name: "Mango Sago", category: "Fruit Tea", priceCents: 6500, imageKey: "mango-sago", available: false }], toppings: [] }, "/api/shop/promotion": { memberDiscountPercent: 10 } });
    render(<StaffMenu />); await flush();
    expect(screen.getByText("Mango Sago")).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByLabelText("available Mango Sago")); });
    expect(calls.find((c) => c.method === "PATCH")).toEqual({ url: "/api/menu/items/d1", method: "PATCH", body: { available: true } });
    fireEvent.change(screen.getByLabelText("new drink name"), { target: { value: "Brown Sugar" } });
    fireEvent.change(screen.getByLabelText("new drink category"), { target: { value: "Milk Tea" } });
    fireEvent.change(screen.getByLabelText("new drink price"), { target: { value: "55" } });
    await act(async () => { fireEvent.click(screen.getByText("Add drink")); });
    expect(calls.find((c) => c.method === "POST")).toEqual({ url: "/api/menu/items", method: "POST", body: { name: "Brown Sugar", category: "Milk Tea", priceCents: 5500 } });
    fireEvent.change(screen.getByLabelText("member discount percent"), { target: { value: "10" } });
    await act(async () => { fireEvent.click(screen.getByText("Save promotion")); });
    expect(calls.find((c) => c.method === "PUT")).toEqual({ url: "/api/shop/promotion", method: "PUT", body: { memberDiscountPercent: 10 } });
  });
});

