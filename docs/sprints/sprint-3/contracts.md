# Sprint 3 Engineering Contracts — Slow Express (v1.1, 10 Dec 2026; v1.0 written 29 Nov 2026 before Sprint 3 implementation)

Change log: v1.1 (10 Dec, before any Sprint 3 / CR-02 code) corrects the F-12 status label, adds the approved change CR-02 (F-21 edit an open order), and records the F-20 look chosen by the team (watercolour sketch, richer milk tones).

Remaining baseline features: F-11 table and QR management, F-12 sales summary, F-13 add items to an open order, plus the plan additions F-19 sweetness slider and F-20 cup visual redesign. F-15 Docker + durable database was delivered in Lab 5.

### F-12 Daily sales summary (FR-14, BR-25) — planned (correction 10 Dec 2026: v1.0 wrongly said "implemented at Deliverable 2"; no F-12 code existed at Deliverable 2)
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
| AC-60 | Daily summary for slow on a day with orders in every status counts all except REJECTED/CANCELLED, sums only PAID totals, top 3 items by quantity | FR-14, BR-25 | F-12 | planned |
| AC-61 | An order of another shop or of another day is not counted; the day boundary uses Asia/Bangkok (23:59:59 counted, next 00:00 not) | BR-25 | F-12 | planned |
| AC-62 | Missing/invalid date → 400; customer → 403 | BR-25 | F-12 | planned |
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


## CR-02 — F-21 Edit an open order (FR-24, BR-30) — approved change, 10 Dec 2026 (before code)
Source: team review of the Sprint 3 build on 10 Dec ("edit the order, it should have the picture and the look of the drink").
Decision: approved for Sprint 3; it extends F-13 (add items) and reuses the F-04 line rules, so no earlier AC changes.

API (customer who placed the order only; other customers 404, operators 403; only while PLACED, else 409):
- `PATCH /api/orders/:id/items/:itemId {quantity?, toppingIds?, sweetness?, note?}` — at least one field; unknown keys 400. The changed
  line is validated exactly like F-04 (BR-02..BR-06, BR-14..BR-17, BR-28) and priced by the server.
- `DELETE /api/orders/:id/items/:itemId` — removes the line; the last line cannot be removed → 409 `LAST_LINE` (cancel the order instead, F-09).
- A line id that belongs to another order → 404. After any change the subtotal, promotion (the order's own percent, `Order.promotionPercent`)
  and member points are recalculated in one transaction (BR-27); nothing changes when the request is refused.
- Order responses now return `items[].id`, `items[].imageKey` and `items[].toppings[].imageKey` so every line can show its cup picture.

UI: every order line, cart line and staff card shows a small cup picture (drink colour, toppings, sweetness). A PLACED order has "Edit order":
each drink opens in the same cup customizer with its saved choices; "Save changes" sends PATCH; "Remove" asks for confirmation first.

| ID | Acceptance criterion | Req | Feature | Status |
|---|---|---|---|---|
| AC-71 | Order lines return their id and pictures (drink imageKey, topping imageKeys) | FR-24 | F-21 | planned |
| AC-72 | Owner changes quantity, toppings, sweetness and note of a line; line total, subtotal, total and points recalculated; line order kept | FR-24, BR-30, BR-27 | F-21 | planned |
| AC-73 | Owner removes a line; the last line cannot be removed (409 LAST_LINE) | BR-30 | F-21 | planned |
| AC-74 | Non-PLACED 409; other customer 404; operator 403; bad body 400; another order's line 404; nothing changes | BR-30, BR-08 | F-21 | planned |
| AC-75 | UI: every order line shows its cup picture with toppings and sweetness; PLACED orders show "Edit order" | FR-24 | F-21 | planned |
| AC-76 | UI: a drink opens in the customizer with its saved choices; Save sends the change; Remove asks first | FR-24 | F-21 | planned |

| Test | AC | Level | Setup | Expected |
|---|---|---|---|---|
| TEST-71 | AC-71 | API | guest order with Boba | id, imageKey, topping imageKey returned |
| TEST-72 | AC-72 | API/DB | alice 0 points, 2 lines; change line 1 to qty 2 + Cream Cheese + 50 % + note | totals 16500, points 16, order of lines kept |
| TEST-73 | AC-73 | API/DB | 2 lines; remove one, then the last | 200 then 409 LAST_LINE; 1 line left |
| TEST-74 | AC-74 | API/DB | other guest, operator, bad bodies, other shop topping, other order's line, accepted order | 404/403/400/404/409; order unchanged |
| TEST-75 | AC-75 | UI component | OrderDetail with stubbed API | 2 line pictures, sweetness on the cup, Edit order only when PLACED |
| TEST-76 | AC-76 | UI component | EditOrder with stubbed API | customizer opens with saved values; PATCH body exact; DELETE after confirm |

### F-20 look chosen by the team (10 Dec 2026)
The cup is drawn in a watercolour sketch style (pencil outline, soft paint, one paint layer per topping) and the milk drinks use richer,
creamier tones (Americano lighter brown). Chosen from drafts on 10 Dec; still presentation only (AC-69, AC-70 unchanged).

## Revision v1.2 (11 Dec 2026, after implementation) — STS detail for TEST-63..TEST-70 and status
The v1.0/v1.1 STS above kept TEST-63..70 as one planned row. The tests were written test-first in #62 (RED commit, 9 failed) and #63 (RED commit, 6 failed);
this revision records them row by row from the executed test files. Nothing above is changed; the AC wording is unchanged.

| Test | AC | Level | Setup / input | Expected | File |
|---|---|---|---|---|---|
| TEST-63 | AC-63 | API/DB | operator slow lists tables (SE-1..SE-3, not the cafe's DC-1), adds T3-A, a guest of T3-A orders, operator regenerates the code, then sets active=false | list own shop only; 201 with a code of 16+ chars; old code 404, new code 200; the old guest's next order 401; after deactivation the new code 404 | server/tests/api/s3.test.ts |
| TEST-64 | AC-64 | API/DB | labels "SE-1" (exists), "" and 11 chars; guest token; cafe operator regenerates/deactivates SE-1 | 409, 400, 400; 403; 404 and 404, SE-1 still active | server/tests/api/s3.test.ts |
| TEST-65 | AC-65 | API/DB | promotion 10 %; alice (0 points) orders 2× Thai Milk Tea (9000 → 8100, earns 8); promotion set back to 0; she adds Matcha Latte + Cream Cheese | 200, 2 lines; subtotal recomputed; promotion still 10 % of the new subtotal (order keeps its own percent); total and points recomputed; her balance equals pointsEarned | server/tests/api/s3.test.ts |
| TEST-66 | AC-66 | API/DB | guest order; other guest; operator; quantity 11; another shop's drink; a drink already in the order; then the order accepted | 404, 403, 400, 400, 400 with still 1 line stored; after accept 409 | server/tests/api/s3.test.ts |
| TEST-67 | AC-67 | API/DB | lines with sweetness 25 and omitted; then 0, 50, 75, 100; then 10, -25, 125, "50", null, 50.5 | stored [25, 100], total 9000 (price unchanged); 201 for each valid value; 400 for each bad value and no order stored | server/tests/api/s3.test.ts |
| TEST-68 | AC-68 | API + UI component | API: order with sweetness 75 read by staff list and customer detail. UI: slider keys ArrowLeft/Home/End and taps on 25 %/50 %, then Add to cart | API returns 75 in both. UI: 100 → 75 (cup data-sweetness 75), 25, 0 (stays 0), 100; values are exactly 0/25/50/75/100; the cart line carries 50 | s3.test.ts; client/src/Sprint3.test.tsx |
| TEST-69 | AC-69 | UI component | Cup for matcha-latte with boba, cream-cheese, lychee-jelly; then sweetness 0 and 100 | liquid colour #829e46; cream cheese above lychee above boba; sweetness 100 has a higher fill-opacity than 0 | client/src/Sprint3.test.tsx |
| TEST-70 | AC-70 | UI component | Cup with animate, then animate + reducedMotion | class cup-animate present, then absent | client/src/Sprint3.test.tsx |

Status at this revision: AC-60..AC-76 implemented and their tests pass on sprint-3-staging 893901c and on main 63a10ae after release PR #64 (server 82/82, client 41/41, E2E 4/4); deployed as Cloud Run revision 00010.
Open point: the 360 px part of AC-70 has no automated test of the open customizer dialog (TEST-51 checks menu, cart and order pages). A manual check on the live release at 360 px passed on 11 Dec 2026 (no horizontal scroll, dialog x 12–348 px).

## Revision v1.3 (Final 4.2) — automated 360 px check for AC-70

Closes the open point above. The test was written after the F-20 code, so it is not a test-first (RED) test; to show it can fail, the same test with reduced motion switched off fails on the animation check (expected 0 running animations, received 1).

| Test | AC | Level | Input / setup | Expected | File |
|---|---|---|---|---|---|
| TEST-70b | AC-70 | E2E (Playwright) | 360 x 740 mobile viewport, reducedMotion: reduce; open Thai Milk Tea, add Boba Pearls, tap sweetness 50 %, Add to cart | scrollWidth <= clientWidth; no element of the dialog outside the screen; boba layer shown; 50 %; 0 running animations; Add to cart in view and adds the line | client/e2e/sprint3.spec.ts |

