import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, act, within } from "@testing-library/react";
import { OrderDetail, EditOrder } from "./App";

// CR-02 / F-21 UI (TEST-75, TEST-76): pictures on order lines and editing a PLACED order. Written before the UI code.
type Call = { url: string; method: string; body: unknown };
let calls: Call[] = [];
const line = (id: string, name: string, imageKey: string, extra: object = {}) => ({ id, menuItemId: `m-${id}`, itemName: name, imageKey, unitPriceCents: 4500, quantity: 1, note: null, sweetness: 75,
  toppings: [{ toppingId: "t-boba", toppingName: "Boba Pearls", priceCents: 1000, imageKey: "boba" }], lineTotalCents: 5500, ...extra });
const order = (o: object = {}) => ({ id: "o1", status: "PLACED", paymentStatus: "PENDING", totalCents: 11000, callName: "Mint", shop: { name: "Slow Express" }, table: { label: "SE-1" }, createdAt: "",
  items: [line("l1", "Thai Milk Tea", "thai-milk-tea"), line("l2", "Matcha Latte", "matcha-latte", { sweetness: 50 })], ...o });
const menu = { shop: { id: "s", name: "Slow Express" }, categories: [{ name: "Milk Tea", items: [{ id: "m-l1", name: "Thai Milk Tea", priceCents: 4500, imageKey: "thai-milk-tea" }, { id: "m-l2", name: "Matcha Latte", priceCents: 6000, imageKey: "matcha-latte" }] }],
  toppings: [{ id: "t-boba", name: "Boba Pearls", priceCents: 1000, imageKey: "boba" }, { id: "t-cream", name: "Cream Cheese", priceCents: 1500, imageKey: "cream-cheese" }] };
function stub(o: object) {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const body = url.startsWith("/api/menu") ? menu : o;
    return { ok: true, status: 200, json: async () => body } as Response;
  }));
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

describe("CR-02 order lines with pictures and editing", () => {
  it("TEST-75 / AC-75: every order line shows its cup picture with toppings and sweetness; PLACED shows Edit order", async () => {
    stub(order());
    const onEdit = vi.fn();
    render(<OrderDetail id="o1" onBack={() => {}} onEdit={onEdit} />); await flush();
    const pics = screen.getAllByTestId("line-pic");
    expect(pics).toHaveLength(2);
    const cup1 = within(pics[0]).getByRole("img");
    expect(cup1.getAttribute("aria-label")).toBe("cup thai-milk-tea with boba");
    expect(cup1.getAttribute("data-sweetness")).toBe("75");
    expect(within(pics[1]).getByRole("img").getAttribute("data-sweetness")).toBe("50");
    fireEvent.click(screen.getByText("Edit order"));
    expect(onEdit).toHaveBeenCalledWith("o1");
    cleanup(); stub(order({ status: "ACCEPTED" }));
    render(<OrderDetail id="o1" onBack={() => {}} onEdit={onEdit} />); await flush();
    expect(screen.queryByText("Edit order")).toBeNull();
    expect(screen.getAllByTestId("line-pic")).toHaveLength(2);
  });

  it("TEST-76 / AC-76: edit a drink in the cup customizer and save; remove another after confirming", async () => {
    stub(order());
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<EditOrder id="o1" onDone={() => {}} />); await flush();
    const row = within(screen.getByTestId("edit-line-l1"));
    expect(row.getByRole("img").getAttribute("aria-label")).toBe("cup thai-milk-tea with boba");
    fireEvent.click(row.getByText("Change"));
    const dialog = within(screen.getByRole("dialog", { name: "Customize Thai Milk Tea" }));
    expect(dialog.getByRole("slider", { name: "sweetness" }).getAttribute("aria-valuenow")).toBe("75"); // opens with the saved choices
    expect(dialog.getByLabelText("topping Boba Pearls").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(dialog.getByLabelText("topping Cream Cheese"));
    fireEvent.click(dialog.getByLabelText("sweetness 25%"));
    fireEvent.change(dialog.getByLabelText("quantity"), { target: { value: "2" } });
    await act(async () => { fireEvent.click(dialog.getByText("Save changes")); });
    expect(calls.find((c) => c.method === "PATCH")).toEqual({ url: "/api/orders/o1/items/l1", method: "PATCH", body: { quantity: 2, toppingIds: ["t-boba", "t-cream"], sweetness: 25, note: null } });
    await act(async () => { fireEvent.click(within(screen.getByTestId("edit-line-l2")).getByText("Remove")); });
    expect(calls.find((c) => c.method === "DELETE")?.url).toBe("/api/orders/o1/items/l2");
  });
});
