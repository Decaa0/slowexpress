/** BR-24: member promotion in whole satang, rounded down. percent is an integer 0..50. */
export function applyPromotion(subtotalCents: number, percent: number): number {
  return Math.floor((subtotalCents * percent) / 100);
}
export function validPercent(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 50;
}
