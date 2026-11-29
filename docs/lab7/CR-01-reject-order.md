# CR-01 — Operator can reject a PLACED order with a reason (Lab 7 maintenance change)

| Field | Value |
|---|---|
| Change ID | CR-01, GitHub Issue #41 (feature PR #42, release PR #43) |
| Type | Change to behaviour already implemented and accepted in Sprint 1 (not a bug fix) |
| Accepted Sprint 1 baseline | tag `v1.0-sprint1` (28e62b9); UAT-accepted release `main` @ bb54536 (Lab 6, Accepted by UAT Team, 27-28 Nov 2026) |
| Pre-change implementation | `main` @ bb54536 — `server/src/routes/orders.ts` (`POST /:id/accept` only), `server/prisma/schema.prisma` (Order has no rejection fields), `client/src/App.tsx` (operator list has only Accept) |
| Approval | Instructor announcement (Lab 7 Spec Sheet Change, CPE334 group page, Suthep Madarasmi): instructor/TA approval of the change request is **not required**; teams choose the change themselves. Decided by the team on 29 Nov 2026. |

## Original Sprint 1 rule
- FR-08 / AC-25: an operator accepts a PLACED order of their own shop.
- BR-09 / AC-26: only a PLACED order can be accepted; otherwise 409 INVALID_TRANSITION.
- The only status transition is PLACED → ACCEPTED. An operator **cannot refuse** an order; an order the shop cannot make stays PLACED forever and the customer is never told.

## New rule
- FR-21 (new): an operator rejects a PLACED order of their own shop with a reason; the customer sees REJECTED and the reason.
- BR-09 (revised): only a PLACED order can be accepted **or rejected**; ACCEPTED and REJECTED are final.
- BR-18 (new): reason is required, a string of 3..100 characters after trimming; rejectedAt, rejectedById, rejectionReason are stored.

## Reason
Real shops run out of an ingredient after an order is placed or close early. Sprint 1 left such orders stuck in PLACED and the customer waiting with no answer.

## Scope
In: API `POST /api/orders/:id/reject`, DB fields + migration, order response fields, operator Reject button with reason, customer view of the rejection.
Out: refunds/payment (payment stays PENDING, no money moved in Sprint 1), reject after ACCEPTED, notifications/push, editing a reason.

## Acceptance criteria (contract v1.2)
AC-31..AC-35 in `docs/sprints/sprint-1/contracts.md`.

## Boundaries, invalid cases, access
| Case | Expected |
|---|---|
| reason "abc" (3) and 100 chars, with spaces around | 200, stored trimmed |
| reason missing, "ab" (2 after trim), 101 chars, number, extra key | 400 VALIDATION_ERROR, still PLACED |
| order ACCEPTED or already REJECTED | 409 INVALID_TRANSITION |
| accept a REJECTED order | 409 INVALID_TRANSITION |
| guest / member token | 403 FORBIDDEN |
| operator of another shop | 404 NOT_FOUND |
| other customer opens the rejected order | 404 NOT_FOUND |
| two concurrent reject/accept calls | exactly one succeeds (conditional update on status PLACED) |

## Impact table
| Item | Affected | Detail / reason if N/A |
|---|---|---|
| Requirements | FR-08 (unchanged), **FR-21 new**, **BR-09 revised**, **BR-18 new** | `docs/srs.md` |
| Feature | F-06 (revised), F-05 (customer view shows reason) | `contracts.md` §1 |
| System SDS | Order entity: status adds REJECTED; rejectedAt, rejectedById, rejectionReason | `docs/system-sds.md` |
| Acceptance criteria | **AC-31..AC-35 new**; AC-25..AC-28 unchanged and must still pass | `contracts.md` §2 |
| STS tests | **TEST-33..TEST-38 new**; TEST-25..TEST-28, TEST-29 (E2E) regression | `contracts.md` §3 |
| Code — API | `server/src/routes/orders.ts` (new reject route), `server/src/services/orderService.ts` (`present` adds fields) | |
| Code — rule | `server/src/domain/orderRules.ts` (`validateRejectBody`) | pure, unit-testable |
| Persistence | `server/prisma/schema.prisma` + new migration (3 nullable columns) | additive; no data change |
| Historical data | Existing orders keep status PLACED/ACCEPTED; new columns NULL | no backfill needed |
| Roles/ownership | Same `requireOperator` + own-shop lookup as accept (404 other shop, 403 customer) | reuses BR-08/BR-10 |
| UI | `client/src/App.tsx` operator list (Reject + reason), order detail (Rejected + reason), `client/src/api.ts` | |
| Concurrency | conditional `updateMany where status=PLACED`, same as accept | |
| Payments/rewards | Payment: N/A (PENDING only in Sprint 1). **Points: affected** — reject returns pointsRedeemed and removes pointsEarned in the same transaction, balance never below 0; rejected orders are left out of the rewards history (AC-36, TEST-39, added v1.2.1 after the pre-release check) | `server/src/routes/orders.ts`, `server/src/routes/auth.ts` |

## Behaviour that must not change (regression)
Order placement and totals (AC-10..AC-20), customer isolation (AC-21..AC-23), operator isolation and accept (AC-24..AC-28), UI journey (AC-29). Protected by the full server suite (`cd server && npx vitest run`) and client suite (`cd client && npx vitest run`), unchanged.
