# Sprint 3 Engineering Contracts — Slow Express (v1.0, written 29 Nov 2026 before Sprint 3 implementation)

Remaining baseline features: F-11 table and QR management, F-12 sales summary, F-13 add items to an open order, plus the plan additions F-19 sweetness slider and F-20 cup visual redesign. F-15 Docker + durable database was delivered in Lab 5.

### F-12 Daily sales summary (FR-14, BR-25) — implemented at Deliverable 2
API: `GET /api/reports/daily?date=YYYY-MM-DD` — operator only (customer 403), own shop only. Day = 00:00..23:59 Asia/Bangkok. Returns `{date, ordersCount, paidOrders, paidRevenueCents, topItems:[{name, quantity}]}`: ordersCount counts the shop's orders of that day except REJECTED and CANCELLED; paidRevenueCents sums totalCents of PAID orders; topItems are the 3 drink names with the highest quantity (ties by name). Missing or invalid date → 400. Other shops' orders are never counted. UI: operator "Today" panel.

### F-11 Table and QR management (FR-13, BR-26) — planned
API: `GET /api/tables/manage` (operator, own shop); `POST /api/tables {label}` (label 1..10, unique per shop → 409); `PATCH /api/tables/:id {active}`; `POST /api/tables/:id/regenerate-code` gives a new random code and the old code stops working (404, and old guest sessions of that table can no longer order). Customer 403, other shop 404.

### F-13 Add items to an open order (FR-15, BR-27) — planned
API: `POST /api/orders/:id/items {items:[...]}` — only the order's owner, only while PLACED, same table; lines validated like F-04 (BR-02..BR-06, BR-14..BR-17); totals recomputed by the server and points/promotion recalculated in one transaction; other customer 404; operator 403; non-PLACED 409.

### F-19 Sweetness level (FR-22, BR-28) — approved plan addition, planned for Sprint 3 (not built at Deliverable 2)
Every drink line carries `sweetness` ∈ {0, 25, 50, 75, 100} (percent, default 100 when omitted). Any other value or type → 400 `VALIDATION_ERROR` and nothing is stored. The value is stored on the order line, returned in order responses, and shown to staff ("75% sweet"). Price is not affected. UI: in the drink customizer a slider (a line with a draggable knob) snaps to the 5 values; keyboard arrows and tapping a point also work; the cup picture shows the level; the cart, order detail and staff card show it. Data: OrderItem.sweetness Int default 100 (migration).


**UI design (sweetness slider, planned):**
```
Sweetness   0%    25%    50%    75%   100%
            |------|------|------●------|
                                 75%
```
- A line with a knob the customer drags, in the same drink customizer as the drag-a-topping cup.
- The knob snaps to 0, 25, 50, 75 or 100 %; tapping a point or the arrow keys also move it.
- The cup picture reacts while dragging (a sugar level or label on the cup), like toppings change the cup.
- Default 100 %. The cart, the order detail and the staff order card show it, e.g. "Thai Milk Tea · 75% sweet".
- The server is the authority: only 0/25/50/75/100 are accepted (else 400); the price never changes.
- Tests planned: UI component test (drag/keys snap, cup changes, cart line carries the value) and API tests (valid values stored, invalid 400, shown to staff).


### F-20 Cup visual redesign (FR-23, BR-29) — approved plan addition, planned for Sprint 3 (not built at Deliverable 2)
Improves how the drink and toppings look in the customizer cup. Pure presentation: prices, order data and API do not change.

| Part | Now | Planned design |
|---|---|---|
| Drink liquid | one plain fill | colour per drink (Thai tea orange, matcha green, taro purple, coffee brown, fruit tea clear red/yellow), soft gradient and top shine |
| Pour | fill appears at once | short pour animation when the drink is chosen |
| Ice | none | a few clear ice cubes near the top |
| Toppings | simple icons | placed where they really go: boba pearls sink to the bottom, cream cheese foams on top, jelly and fruit float in the middle; drop in with a small bounce when dragged onto the cup |
| Sweetness (F-19) | none | slider makes the drink colour slightly richer when sweeter |

Rules: the picture is derived only from the chosen drink, toppings and sweetness; it never changes price or stored data; it stays fast on a 360 px phone; with reduced motion the animations are off and a static picture is shown.
Data: MenuItem.colorKey (planned, seeded per drink). UI only otherwise.

## Acceptance criteria
| ID | Acceptance criterion | Req | Feature | Status |
|---|---|---|---|---|
| AC-60 | Daily summary for slow on a day with orders in every status counts all except REJECTED/CANCELLED, sums only PAID totals, top 3 items by quantity | FR-14, BR-25 | F-12 | implemented |
| AC-61 | An order of another shop or of another day is not counted; the day boundary uses Asia/Bangkok (23:59:59 counted, next 00:00 not) | BR-25 | F-12 | implemented |
| AC-62 | Missing/invalid date → 400; customer → 403 | BR-25 | F-12 | implemented |
| AC-63 | Operator adds a table, deactivates it, and regenerates its code; old code → 404 | FR-13, BR-26 | F-11 | planned |
| AC-64 | Duplicate label 409; customer 403; other shop 404 | BR-26 | F-11 | planned |
| AC-65 | Owner adds lines to a PLACED order; total recomputed; points/promotion recalculated | FR-15, BR-27 | F-13 | planned |
| AC-67 | A line with sweetness 0/25/50/75/100 is accepted and stored; omitted → 100; other values → 400, nothing stored; price unchanged | FR-22, BR-28 | F-19 | planned |
| AC-68 | Staff list and customer detail show each line's sweetness; the customizer slider snaps to the 5 values and updates the cup | FR-22 | F-19 | planned |
| AC-69 | The cup shows the colour of the chosen drink; each topping appears in its layer (boba bottom, cream top, jelly/fruit middle); adding/removing a topping updates the picture; price and payload unchanged | FR-23, BR-29 | F-20 | planned |
| AC-70 | At 360 px and with reduced motion the cup renders without animation and without horizontal scroll | FR-23, NFR-06 | F-20 | planned |
| AC-66 | Non-PLACED 409; other customer 404; operator 403; invalid line 400 and nothing stored | BR-27 | F-13 | planned |

## STS
| Test | AC | Level | Setup | Expected |
|---|---|---|---|---|
| TEST-60 | AC-60 | API/DB | orders for slow today in PLACED, ACCEPTED+PAID, SERVED+PAID, REJECTED, CANCELLED | counts and sums as AC-60 |
| TEST-61 | AC-61 | API/DB + Unit | cafe order; orders at 23:59:59 and 00:00 Bangkok | boundary exact; cafe not counted |
| TEST-62 | AC-62 | API | no date, 2026-13-40, guest | 400, 400, 403 |
| TEST-63..70 | AC-63..70 | API/DB + UI | planned | planned for 13 Dec |
