import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { Orders, OrderDetail } from "./App";

// Lab 7 CR-01, TEST-38 (AC-31, AC-35): operator Reject with a reason; customer sees the rejection.
const base = { paymentStatus: "PENDING", totalCents: 5500, callName: null, shop: { name: "Slow Express" }, table: { label: "SE-1" }, createdAt: "", items: [] };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("CR-01 reject UI (TEST-38)", () => {
  it("operator presses Reject, gives a reason, and the reject API is called with it", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal("prompt", vi.fn(() => "Milk ran out"));
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return { ok: true, status: 200, json: async () => (init?.method === "POST" ? { ...base, id: "o1", status: "REJECTED" } : [{ ...base, id: "o1", status: "PLACED" }]) } as Response;
    }));
    render(<Orders staff onOpen={() => {}} />);
    await act(async () => {});
    await act(async () => { fireEvent.click(screen.getByText("Reject")); });
    const post = calls.find((c) => c.init?.method === "POST");
    expect(post?.url).toContain("/orders/o1/reject");
    expect(JSON.parse(String(post?.init?.body))).toEqual({ reason: "Milk ran out" });
  });
  it("cancelling the reason prompt sends nothing", async () => {
    const calls: RequestInit[] = [];
    vi.stubGlobal("prompt", vi.fn(() => null));
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init?: RequestInit) => { calls.push(init ?? {}); return { ok: true, status: 200, json: async () => [{ ...base, id: "o1", status: "PLACED" }] } as Response; }));
    render(<Orders staff onOpen={() => {}} />);
    await act(async () => {});
    await act(async () => { fireEvent.click(screen.getByText("Reject")); });
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });
  it("customer order detail shows Rejected and the reason", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ...base, id: "o1", status: "REJECTED", rejectionReason: "Milk ran out" }) }) as Response));
    render(<OrderDetail id="o1" onBack={() => {}} />);
    await act(async () => {});
    expect(screen.getByTestId("rejection").textContent).toContain("Milk ran out");
  });
});
