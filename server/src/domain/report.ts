/** Sprint 3 F-12 (BR-25): the shop day is 00:00..23:59:59 Asia/Bangkok (UTC+7, no daylight saving). */
const BKK_MS = 7 * 3600_000;
export function bangkokDay(d: Date): string {
  return new Date(d.getTime() + BKK_MS).toISOString().slice(0, 10);
}
/** "YYYY-MM-DD" -> [start, end) in UTC, or null when the date is missing or not a real calendar day. */
export function bangkokRange(date: unknown): [Date, Date] | null {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [y, m, d] = date.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d);
  if (new Date(utc).toISOString().slice(0, 10) !== date) return null;
  return [new Date(utc - BKK_MS), new Date(utc - BKK_MS + 24 * 3600_000)];
}
/** Top 3 drinks by quantity, ties by name. */
export function topItems(lines: { itemName: string; quantity: number }[], n = 3) {
  const q = new Map<string, number>();
  for (const l of lines) q.set(l.itemName, (q.get(l.itemName) ?? 0) + l.quantity);
  return [...q].map(([name, quantity]) => ({ name, quantity })).sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name)).slice(0, n);
}
