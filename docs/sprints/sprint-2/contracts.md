# Sprint 2 Engineering Contracts — Slow Express (v1.0, written before Sprint 2 implementation, 29 Nov 2026)

Scope (Deliverable 1 Part D, Sprint 2 "core expansion"): F-07 kitchen workflow, F-08 simulated payment, F-09 cancel own order, F-10 menu management, F-14 mobile/performance, F-16 member points (baseline revision), F-17 member promotion, F-18 ready board The sweetness slider (F-19) was added to the plan on 29 Nov 2026 and is scheduled for Sprint 3 (see sprint-3/contracts.md); it is not part of Sprint 2. Work goes through one Issue and one reviewed PR per group into `sprint-2-staging`, then a release PR to `main` tagged `v2.0-sprint2`. Sprint 1 contracts (v1.2.2) stay in force; nothing here weakens them. All rules are enforced by the backend; the UI only mirrors them. Errors keep the shape `{error:{code,message}}` (NFR-04).

## 0. Order life cycle after Sprint 2
```
PLACED --accept (op)--> ACCEPTED --start (op)--> PREPARING --serve (op)--> SERVED
PLACED --reject+reason (op, Lab 7)--> REJECTED        PLACED --cancel (owner customer)--> CANCELLED
paymentStatus PENDING --pay (op, when ACCEPTED/PREPARING/SERVED)--> PAID
```
Final states: SERVED, REJECTED, CANCELLED. Any other move returns 409 `INVALID_TRANSITION`.

## 1. Feature contracts

### F-07 Kitchen workflow (FR-09, BR-19)
API: `POST /api/orders/:id/status {status}` — operator only (customer 403), own shop only (other shop 404). Allowed: ACCEPTED → PREPARING (sets preparingAt), PREPARING → SERVED (sets servedAt). Any other pair 409 `INVALID_TRANSITION`; status not one of PREPARING/SERVED or extra keys → 400 `VALIDATION_ERROR`. Conditional update on the current status, so two clicks cannot both win.
Data: Order.preparingAt?, Order.servedAt? (migration, nullable). UI: operator card shows "Start preparing" on ACCEPTED and "Served" on PREPARING; customer detail shows the new status.

### F-18 Ready board (FR-20, BR-20)
API: `GET /api/shops/:shopId/ready` — public, no token. Returns `{shop:{id,name}, ready:[{callName, tableLabel, servedAt}]}` for orders of that shop SERVED in the last 30 minutes, newest first, at most 20. Orders without a callName show the table label only. No ids, items, prices, emails or member data are returned. Unknown shop → 404. UI: `/ready/:shopId` page that refreshes every 10 s.

### F-08 Simulated payment (FR-10, BR-21)
API: `POST /api/orders/:id/pay` — operator only, own shop. Allowed when status is ACCEPTED, PREPARING or SERVED and paymentStatus is PENDING → PAID, sets paidAt. PLACED, REJECTED, CANCELLED or already PAID → 409 (`INVALID_TRANSITION` / `ALREADY_PAID`). No money moves; the amount is the stored totalCents. UI: operator "Mark paid" button; customer sees "Paid".

### F-09 Cancel own order (FR-11, BR-22)
API: `POST /api/orders/:id/cancel` — only the customer who placed it (same guest session or same member); other customers 404; operators 403. Allowed only while PLACED → CANCELLED (cancelledAt). Otherwise 409 `INVALID_TRANSITION`. Points are corrected in the same transaction exactly like a reject (BR-18): spent points returned, earned points removed, never below 0. UI: "Cancel order" button on the customer's PLACED order with a confirm step.

### F-10 Menu management (FR-12, BR-23) — drinks and toppings
API (operator only, own shop; customers 403; other shop's item 404). The same rules apply to toppings through `POST /api/menu/toppings` and `PATCH /api/menu/toppings/:id` (name 2..30, priceCents 0..10000, available):
- `GET /api/menu/manage` → all own items including unavailable ones.
- `POST /api/menu/items {name, category, priceCents, imageKey?}` → 201. name 2..40 chars, category 2..30, priceCents integer 100..100000 (1..1,000 THB). Unknown keys → 400. A name already used in the same shop → 409 `DUPLICATE_NAME`.
- `PATCH /api/menu/items/:id {name?, category?, priceCents?, available?}` → 200; same validation.
Existing orders keep their copied names and prices (BR-06/BR-15): editing a price never changes a stored order. Customers see changes on the next menu load; an unavailable item disappears from `GET /api/menu`. UI: operator "Menu" tab with a list, add form, edit price, and an available toggle.

### F-17 Member promotion (FR-18, BR-13, BR-24)
API: `PUT /api/shop/promotion {memberDiscountPercent}` — operator only, own shop; integer 0..50 (0 = off), else 400. `GET /api/menu` returns `memberDiscountPercent` for the shop.
Rule at order time (server only): for a **member** order, promotionCents = floor(subtotal × percent / 100); points redemption (Sprint 1 rewards) then applies to the remaining amount; total = subtotal − promotionCents − points discount; points earned are computed on the final total. Guests never get the promotion. The percent is copied into the order (promotionCents), so later promotion changes do not change stored orders.
Data: Shop.memberDiscountPercent (default 0), Order.promotionCents (default 0) (migration).

### F-16 Member points (FR-17, BR-13) — approved plan revision
Deliverable 1 planned "1 point per 10 THB when an order is served". The feature was built earlier, in Lab 5 release B, with points earned when the order is **placed** (1 point per 10 THB of the final total; redeem 1 point = 0.10 THB). Approved revision (team, 29 Nov 2026): keep earning at placement, because the Lab 7 change reverses points on reject and F-09 reverses them on cancel, so a member never keeps points for an order that is not made. Behaviour kept as implemented; verified by the Sprint 1 rewards suite, TEST-39 and TEST-46.

### F-14 Mobile and performance (NFR-05, NFR-06)
NFR-05: `GET /api/menu` and `GET /api/orders` each answer in under 500 ms on the seeded database (median of 5 calls, measured by an automated timing test). NFR-06: customer menu, cart and order pages have no horizontal scroll at 360 px width (CSS rule + manual screenshot at 360 px).

## 2. Acceptance criteria
| ID | Acceptance criterion | Req | Feature |
|---|---|---|---|
| AC-40 | Operator moves own ACCEPTED order to PREPARING then SERVED: 200 each, preparingAt/servedAt persisted | FR-09 | F-07 |
| AC-41 | PLACED→PREPARING, PREPARING→PREPARING, SERVED→anything, REJECTED/CANCELLED→anything give 409; bad status value or extra key 400; nothing changes | BR-19 | F-07 |
| AC-42 | Guest/member calling status → 403; operator of another shop → 404; order unchanged | BR-08, BR-10 | F-07 |
| AC-43 | Ready board without a token lists callName + table of SERVED orders of that shop from the last 30 min, newest first, max 20; never items, prices, ids or other shops' orders; unknown shop 404 | FR-20, BR-20 | F-18 |
| AC-44 | Operator marks an ACCEPTED/PREPARING/SERVED own order PAID: 200, paidAt set; PLACED/REJECTED/CANCELLED → 409; second pay → 409 ALREADY_PAID; customer 403; other shop 404 | FR-10, BR-21 | F-08 |
| AC-45 | The owner (guest session or member) cancels a PLACED order: 200 CANCELLED, cancelledAt set; non-PLACED → 409; other customer → 404; operator → 403 | FR-11, BR-22 | F-09 |
| AC-46 | Cancelling a member order returns spent points and removes earned points in one transaction (never below 0); cancelled orders leave the rewards history | BR-22, BR-13 | F-09, F-16 |
| AC-47 | Operator lists all own items and toppings incl. unavailable; creates an item (and a topping) (201) at price boundaries 100 and 100000; 99, 100001, 1.5, name 1 or 41 chars, extra key → 400; duplicate name in shop → 409 | FR-12, BR-23 | F-10 |
| AC-48 | Operator edits price/availability of own item; unavailable item disappears from the customer menu; an order placed before a price change keeps its old price; other shop's item 404; customer 403 | FR-12, BR-06, BR-23 | F-10 |
| AC-49 | Operator sets memberDiscountPercent 0..50 (51, -1, 1.5 → 400; customer 403); a member order gets promotionCents = floor(subtotal × p / 100) and total = subtotal − promo − points; a guest order at the same shop gets no promotion; changing the percent later leaves old orders unchanged | FR-18, BR-13, BR-24 | F-17 |
| AC-50 | Menu and order list respond in under 500 ms (median of 5) on seeded data | NFR-05 | F-14 |
| AC-51 | At 360 px wide the customer menu, cart and order pages have no horizontal scroll | NFR-06 | F-14 |
| AC-52 | UI: operator card shows Start preparing / Served / Mark paid at the right states; customer can cancel a PLACED order; ready board page lists call names | FR-09..FR-11, FR-20 | F-07..F-09, F-18 |

## 3. Software Test Specification (STS)
| Test | AC | Level | Setup / input | Expected |
|---|---|---|---|---|
| TEST-40 | AC-40 | API/DB | accepted order of slow | PREPARING then SERVED 200; DB timestamps set |
| TEST-41 | AC-41 | API | orders in PLACED, PREPARING, SERVED, REJECTED, CANCELLED; bodies {status:"X"}, extra key | 409 / 400; unchanged |
| TEST-42 | AC-42 | API | guest, member, cafe operator | 403, 403, 404 |
| TEST-43 | AC-43 | API | served orders of slow (one 31 min old), one of cafe, 22 recent ones | only slow, recent, ≤ 20, newest first, only callName/tableLabel/servedAt keys; random shop 404 |
| TEST-44 | AC-44 | API/DB | orders in each status; pay twice; guest; cafe | rules as AC-44 |
| TEST-45 | AC-45 | API/DB | guest order; second guest; member; operator | rules as AC-45 |
| TEST-46 | AC-46 | API/DB | alice 350 points, redeeming order then cancel | balance back; history excludes it |
| TEST-47 | AC-47 | API/DB | slow operator; boundary bodies | 201 / 400 / 409 as AC-47 |
| TEST-48 | AC-48 | API/DB | place order, change price, toggle unavailable | old order keeps price; item absent from menu; 404/403 |
| TEST-49 | AC-49 | API/DB + Unit | percent 10, member subtotal 4500 + 350 points; guest order; change to 20 | promo 450, totals as rule; guest 0; old order unchanged; bad percents 400 |
| TEST-U03 | AC-49 | Unit | applyPromotion pure function boundaries (0 %, 50 %, odd satang) | floor rounding exact |
| TEST-50 | AC-50 | API timing | seeded db, 5 calls each | median < 500 ms |
| TEST-51 | AC-51 | Manual | browser at 360 px | screenshot, no horizontal scroll |
| TEST-52 | AC-52 | UI component | Orders/OrderDetail/ReadyBoard with stubbed API | right buttons per status; cancel calls API; board lists names |

## 4. Definition of Done (Sprint 2)
Contract and STS committed before the code of each feature; RED test shown before GREEN; server and client suites pass with 0 skipped; tsc and build pass; reviewed PR into sprint-2 with CI green; release PR to main reviewed; deployed to GCP and smoke-checked; README and traceability updated.

## Addendum v1.1 (11 Dec 2026, after delivery) — layer changes per feature

Added after delivery to state explicitly which layers needed no change; v1.0 above is unchanged. Data column = migrations `20261210120000_sprint2_order_lifecycle` and `20261210130000_sprint2_menu_promotion`.

| Feature | UI | API | Data (schema) | Rules / permissions |
|---|---|---|---|---|
| F-07 Kitchen workflow | Operator card: Start preparing, Served | POST /api/orders/:id/status | Order.preparingAt, Order.servedAt (nullable) | BR-19 transitions; operator own shop |
| F-18 Ready board | Public /ready/:shopId page | GET /api/shops/:shopId/ready (no token) | No change (reads callName, table label, servedAt) | BR-20: no ids, prices or member data |
| F-08 Simulated payment | Mark paid button; customer sees Paid | POST /api/orders/:id/pay | Order.paidAt (paymentStatus already existed) | BR-21; operator own shop |
| F-09 Cancel own order | Cancel order with confirm | POST /api/orders/:id/cancel | Order.cancelledAt | BR-22 owner only, PLACED only; points corrected |
| F-10 Menu management | Operator Menu tab | GET /api/menu/manage; POST/PATCH items and toppings | No change (available, price fields already existed) | BR-23; prices copied into orders (BR-06) |
| F-17 Member promotion | Promotion setting; member order shows promotion | PUT /api/shop/promotion; GET /api/menu adds the percent | Shop.memberDiscountPercent, Order.promotionCents (default 0) | BR-24 members only, computed by the server |
| F-16 Member points (revision) | No change | No change (cancel uses the F-09 endpoint) | No change | BR-13 revision CH-11: reverse on cancel |
| F-14 Phone / performance | CSS only (no horizontal scroll at 360 px) | No change | No change | NFR-05 < 500 ms, NFR-06 360 px |

