# Feature inventory

Status as of 11 Dec 2026: Sprint 2 release `v2.0-sprint2` (d9e7ca8); Sprint 3 release PR #64 merged into main as 63a10ae and deployed (revision 00010).

| ID | Feature | Requirements | Depends on | Sprint | Status |
|---|---|---|---|---|---|
| F-01 | Authentication and session (member/operator login, logout, me) | FR-01, FR-02, NFR-01, NFR-02, NFR-04 | — | 1 | accepted (v1.0-sprint1) |
| F-02 | Resolve table QR and start guest session | FR-03, FR-16, BR-11, BR-12 | F-01 | 1 | accepted (v1.0-sprint1) |
| F-03 | Browse table menu (drinks, categories, pictures, toppings) | FR-04, BR-04, BR-05 | F-01, F-02 | 1 | accepted (v1.0-sprint1) |
| F-04 | Place order with toppings, notes and call name (drag-a-topping-onto-the-cup customizer in the UI) | FR-05, FR-19, BR-01..BR-06, BR-10, BR-14..BR-17 | F-02, F-03 | 1 | accepted (v1.0-sprint1) |
| F-05 | My orders and detail | FR-06, BR-07 | F-04 | 1 | accepted (v1.0-sprint1) |
| F-06 | Incoming orders, accept and reject (reject added by Lab 7 CR-01) | FR-07, FR-08, FR-21, BR-08, BR-09, BR-10, BR-18 | F-04 | 1 | accepted (Lab 7 release 6f3f4b4) |
| F-07 | Kitchen workflow (preparing, served) | FR-09, BR-19 | F-06 | 2 | accepted (v2.0-sprint2) |
| F-08 | Simulated payment | FR-10, BR-21 | F-06 | 2 | accepted (v2.0-sprint2) |
| F-09 | Cancel own order | FR-11, BR-22 | F-04 | 2 | accepted (v2.0-sprint2) |
| F-10 | Menu management (drinks and toppings) | FR-12, BR-23 | F-01 | 2 | accepted (v2.0-sprint2) |
| F-16 | Member points (revision CH-11: earned at placement, reversed on reject/cancel) | FR-17, BR-13 | F-04 | 2 | accepted (built Lab 5; cancel case v2.0-sprint2) |
| F-17 | Member promotions | FR-18, BR-13, BR-24 | F-16 | 2 | accepted (v2.0-sprint2) |
| F-18 | Ready board (call names of served orders) | FR-20, BR-20 | F-07 | 2 | accepted (v2.0-sprint2) |
| F-14 | Mobile usability and performance hardening | NFR-05, NFR-06 | all | 2–3 | accepted (v2.0-sprint2: TEST-50, TEST-51) |
| F-11 | Table and QR management | FR-13, BR-26 | F-02 | 3 | accepted (#62, #63, release #64 → main 63a10ae) |
| F-12 | Daily sales summary | FR-14, BR-25 | F-08 | 3 | accepted (#62, #63, release #64 → main 63a10ae) |
| F-13 | Add items to an open order | FR-15, BR-27 | F-04 | 3 | accepted (#62, #63, release #64 → main 63a10ae) |
| F-19 | Sweetness level slider (approved plan addition CH-12) | FR-22, BR-28 | F-04 | 3 | accepted (#62, #63, release #64 → main 63a10ae) |
| F-20 | Cup visual redesign: drink colour, topping layers, pour animation, watercolour look (approved plan addition CH-12) | FR-23, BR-29 | F-03, F-04, F-19 | 3 | accepted (#63, release #64 → main 63a10ae) |
| F-21 | Edit an open order, pictures on every order line (approved change CR-02, 10 Dec 2026) | FR-24, BR-30 | F-13, F-04 | 3 | accepted (#62, #63, release #64 → main 63a10ae) |
| F-15 | Docker and durable database | NFR-07 | all | 3 (Lab 5) | accepted (Lab 5 release v1.0-lab5) |