# Slow Express — QR table ordering (CPE 334 Project, Theme 4: Ordering)

Customers scan the QR code on their table, order drinks as a **guest** (or sign in as a **member**), and drag toppings onto the cup to customize. Staff sign in, see incoming orders for their shop and accept them, or reject them with a reason (Lab 7 change CR-01). Sprint 2 adds the kitchen flow (Start preparing → Served), simulated payment (Mark paid), customer cancel, a public ready board (`/ready/<shopId>`), and a staff Menu tab to edit drinks, toppings and the member promotion. The product is shop-agnostic (shop, tables, menu and toppings are data); the seeded context is the drink shop **Slow Express**.

## Setup
```bash
docker run -d --name slowexpress-pg -e POSTGRES_USER=slowexpress -e POSTGRES_PASSWORD=localdev -e POSTGRES_DB=slowexpress -p 5433:5432 postgres:16-alpine
cd server && cp .env.example .env     # then set DATABASE_URL, JWT_SECRET and DEMO_PASSWORD
npm install && npm run db:migrate && npm run seed   # Postgres schema from the committed migration + synthetic demo data
npm run qr                             # writes docs/qr/<table>.png and prints each table's link
npm start                              # API on http://localhost:4000
cd ../client && npm install && npm run dev   # web app on http://localhost:5173 (proxies /api)
```
Open a printed link (`http://localhost:5173/t/<code>`) or scan a PNG from `docs/qr/`. Staff screen: `http://localhost:5173/staff`.

Demo accounts (synthetic, local only; password is whatever you set as `DEMO_PASSWORD` in `server/.env`; it is never stored in code): members `alice@demo.test`, `bob@demo.test`; staff `slow@demo.test` (Slow Express), `cafe@demo.test` (Demo Cafe). Guests need no account.

## Printable table QR sheet
Run `cd server && npm run qr`, then open `docs/qr/index.html` and print on A4. Each active table gets a card with its shop, table label and embedded QR image. Inactive tables are excluded. The default links use localhost (same-computer demo only). For phones, set `PUBLIC_URL` to the reachable web app address before generating, for example `PUBLIC_URL=http://192.168.1.10:5173 npm run qr`; replace that example with your actual address. Regenerate after seeding a fresh database or changing the address. The checked-in HTML is a demo output, not a deployment configuration.

## Run with Docker
```bash
cp .env.example .env && docker compose up --build   # then open http://localhost:8080
```
See `docs/labs/lab-05/deployment.md` for what each service does.

## Tests and build
```bash
cd server && npm test        # 69 tests at Sprint 2: API/DB integration + readiness + unit + QR sheet (needs the Postgres container above and a test database: docker exec slowexpress-pg psql -U slowexpress -c 'create database slowexpress_test;') (npx tsc --noEmit also passes)
cd client && npm test        # 33 UI component tests at Sprint 2 (customizer, refresh, invalid QR, kitchen/pay/cancel buttons, ready board, menu panel)
cd client && npx playwright install chromium   # once
cd client && npm run test:e2e   # AC-29 + Sprint 2 journeys (order -> served -> paid -> ready board, cancel, 360 px), isolated database, ports 4005/5175
cd client && npm run build   # type-check + production build
```

## Demo sequence (reproduces the Part F screenshots)
1. Open a Slow Express table link; tap *Peach Oolong*; drag *Cream Cheese* (and others) onto the cup; the cup picture changes; a 4th topping is refused.
2. Add to cart, enter a name to be called, place the order; the detail page shows the server-computed total.
3. Open `/staff`, sign in as `slow@demo.test`, press *Accept*; status becomes ACCEPTED.
4. Press *Start preparing*, then *Served*, then *Mark paid*; open *Ready board ↗*: the call name is listed.
5. As the customer, place another order and press *Cancel order* while it is still PLACED.
6. Staff *Menu* tab: add a drink, turn one off (it leaves the customer menu), set the member promotion to 10 %; a signed-in member's next order shows the promotion.

## Documents
`docs/srs.md`, `docs/features.md`, `docs/traceability.md`, `docs/system-sds.md`, `docs/sprints/plan.md`, `docs/sprints/sprint-1/contracts.md`, `docs/sprints/sprint-2/contracts.md`, `docs/sprints/sprint-3/contracts.md` (AC + STS + DoD). TDD evidence in `evidence/` (red before implementation, green after). Screenshots in `evidence/shots/`.

## Configuration
`server/.env.example` lists `DATABASE_URL`, `JWT_SECRET`, `DEMO_PASSWORD`, `PORT`, `CORS_ORIGIN`. Never commit real secrets. See `docs/labs/lab-05/deployment.md` for the cloud settings.