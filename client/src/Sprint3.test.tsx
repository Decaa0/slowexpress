import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, act, within } from "@testing-library/react";
import { Orders, OrderDetail, StaffTables, StaffToday } from "./App";
import Customizer, { SWEETNESS } from "./Customizer";
import Cup from "./Cup";

// Sprint 3 UI tests: F-11 tables, F-12 sales summary, TEST-68 sweetness (slider + shown to staff/customer), TEST-69/70 cup. Written before the UI code.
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

describe("TEST-68 / AC-68 sweetness is shown to staff and customer", () => {
  it("staff card and customer detail show each line's sweetness", async () => {
    stub({ "/api/orders": [order({ id: "a", status: "ACCEPTED" })] });
    render(<Orders staff onOpen={() => {}} />); await flush();
    expect(within(screen.getByTestId("order-a")).getByText(/75% sweet/)).toBeTruthy();
    cleanup(); stub({ "/api/orders/o1": order({}) });
    render(<OrderDetail id="o1" onBack={() => {}} />); await flush();
    expect(screen.getByText(/75% sweet/)).toBeTruthy();
  });
});

describe("F-11 / F-12 staff panels", () => {
  it("tables panel adds a table and regenerates a code", async () => {
    stub({ "/api/tables/manage": [{ id: "t1", label: "SE-1", code: "demo-se-1", active: true }] });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<StaffTables />); await flush();
    expect(screen.getByText("SE-1")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("new table label"), { target: { value: "SE-4" } });
    await act(async () => { fireEvent.click(screen.getByText("Add table")); });
    expect(calls.find((c) => c.method === "POST")).toEqual({ url: "/api/tables", method: "POST", body: { label: "SE-4" } });
    await act(async () => { fireEvent.click(screen.getByText("New code")); });
    expect(calls.some((c) => c.url === "/api/tables/t1/regenerate-code")).toBe(true);
  });
  it("today panel shows the daily summary", async () => {
    stub({ "/api/reports/daily": { date: "2026-12-10", ordersCount: 3, paidOrders: 2, paidRevenueCents: 10500, topItems: [{ name: "Thai Milk Tea", quantity: 4 }] } });
    render(<StaffToday />); await flush();
    expect(calls[0].url).toMatch(/^\/api\/reports\/daily\?date=\d{4}-\d{2}-\d{2}$/);
    expect(screen.getByTestId("orders-count").textContent).toBe("3");
    expect(screen.getByTestId("paid-revenue").textContent).toBe("฿105");
    expect(screen.getByText(/Thai Milk Tea/)).toBeTruthy();
  });
});

describe("F-19 sweetness slider (TEST-68 UI) and F-20 cup (TEST-69, TEST-70)", () => {
  const drink = { id: "d1", name: "Thai Milk Tea", priceCents: 4500, imageKey: "thai-milk-tea" };
  it("slider snaps to 0/25/50/75/100 with keys and taps, the cup follows, the cart line carries it", () => {
    const onAdd = vi.fn();
    render(<Customizer drink={drink} toppings={[]} onAdd={onAdd} onClose={() => {}} />);
    const s = screen.getByRole("slider", { name: "sweetness" });
    expect(s.getAttribute("aria-valuenow")).toBe("100");
    fireEvent.keyDown(s, { key: "ArrowLeft" });
    expect(s.getAttribute("aria-valuenow")).toBe("75");
    expect(screen.getByRole("img", { name: /cup/ }).getAttribute("data-sweetness")).toBe("75");
    fireEvent.click(screen.getByLabelText("sweetness 25%"));
    expect(s.getAttribute("aria-valuenow")).toBe("25");
    fireEvent.keyDown(s, { key: "Home" }); expect(s.getAttribute("aria-valuenow")).toBe("0");
    fireEvent.keyDown(s, { key: "ArrowLeft" }); expect(s.getAttribute("aria-valuenow")).toBe("0");
    fireEvent.keyDown(s, { key: "End" }); expect(s.getAttribute("aria-valuenow")).toBe("100");
    expect(SWEETNESS).toEqual([0, 25, 50, 75, 100]);
    fireEvent.click(screen.getByLabelText("sweetness 50%"));
    fireEvent.click(screen.getByText("Add to cart"));
    expect(onAdd.mock.calls[0][0].sweetness).toBe(50);
  });
  it("cup colour per drink, toppings in their layer, sweeter = richer colour", () => {
    const { container, rerender } = render(<Cup drinkKey="matcha-latte" toppings={["boba", "cream-cheese", "lychee-jelly"]} />);
    expect(screen.getByTestId("liquid").getAttribute("fill")).toBe("#829e46"); // much richer milk tone (picked 10 Dec)
    const y = (id: string) => Number(container.querySelector(`[data-testid=${id}]`)!.getAttribute("data-y"));
    expect(y("layer-cream-cheese")).toBeLessThan(y("layer-lychee")); expect(y("layer-lychee")).toBeLessThan(y("layer-boba"));
    rerender(<Cup drinkKey="matcha-latte" toppings={[]} sweetness={0} />);
    const light = screen.getByTestId("liquid").getAttribute("fill-opacity");
    rerender(<Cup drinkKey="matcha-latte" toppings={[]} sweetness={100} />);
    expect(Number(screen.getByTestId("liquid").getAttribute("fill-opacity"))).toBeGreaterThan(Number(light));
  });
  it("animates the pour and drop-in, but not with reduced motion", () => {
    const { container, rerender } = render(<Cup drinkKey="thai-milk-tea" toppings={["boba"]} animate />);
    expect(container.querySelector("svg")!.classList.contains("cup-animate")).toBe(true);
    rerender(<Cup drinkKey="thai-milk-tea" toppings={["boba"]} animate reducedMotion />);
    expect(container.querySelector("svg")!.classList.contains("cup-animate")).toBe(false);
  });
});