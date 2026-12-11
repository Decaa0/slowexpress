import { describe, it, expect } from "vitest";
import { applyPromotion } from "../../src/domain/promotion";

describe("TEST-U03 / AC-49 applyPromotion", () => {
  it("floors to whole satang at the boundaries", () => {
    expect(applyPromotion(4500, 0)).toBe(0);
    expect(applyPromotion(4500, 50)).toBe(2250);
    expect(applyPromotion(4500, 10)).toBe(450);
    expect(applyPromotion(4999, 15)).toBe(749); // 749.85 -> 749
    expect(applyPromotion(1, 50)).toBe(0);
  });
});
