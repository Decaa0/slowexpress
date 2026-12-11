# Requirements → feature → sprint → verification

| Requirement | Feature | Sprint | Verification (AC / TEST) |
|---|---|---|---|
| FR-01 | F-01 | 1 | AC-01, AC-02 / TEST-01, TEST-02 |
| FR-02 | F-01 | 1 | AC-04 / TEST-04 |
| FR-03 | F-02 | 1 | AC-06 / TEST-06 |
| FR-04 | F-03 | 1 | AC-09, AC-30 / TEST-09, TEST-30 |
| FR-05 | F-04 | 1 | AC-10, AC-29 / TEST-10, TEST-29 |
| FR-06 | F-05 | 1 | AC-21, AC-22 / TEST-21, TEST-22 |
| FR-07 | F-06 | 1 | AC-24 / TEST-24 |
| FR-08 | F-06 | 1 | AC-25, AC-29 / TEST-25, TEST-29 |
| FR-09 | F-07 | 2 | AC-40, AC-41, AC-52 / TEST-40, TEST-41, TEST-52, E2E-S2 — PASS |
| FR-10 | F-08 | 2 | AC-44, AC-52 / TEST-44, TEST-52, E2E-S2 — PASS |
| FR-11 | F-09 | 2 | AC-45, AC-46, AC-52 / TEST-45, TEST-46, TEST-52, E2E-S2 cancel — PASS |
| FR-12 | F-10 | 2 | AC-47, AC-48 / TEST-47, TEST-48, menu panel UI test — PASS |
| FR-13 | F-11 | 3 | planned; contract written in that sprint |
| FR-14 | F-12 | 3 | planned; contract written in that sprint |
| FR-15 | F-13 | 3 | planned; contract written in that sprint |
| FR-16 | F-02 | 1 | AC-07, AC-29 / TEST-07, TEST-29 |
| FR-17 | F-16 | 2 (built Lab 5, revision CH-11) | rewards suite, AC-36, AC-46 / TEST-39, TEST-46 — PASS |
| FR-18 | F-17 | 2 | AC-49 / TEST-49, TEST-U03, menu panel UI test — PASS |
| FR-19 | F-04 | 1 | AC-20 / TEST-20 |
| FR-20 | F-18 | 2 | AC-43, AC-52 / TEST-43, TEST-52, E2E-S2 board — PASS |
| BR-01 | F-04 | 1 | AC-11 / TEST-11 |
| BR-02 | F-04 | 1 | AC-13 / TEST-13 |
| BR-03 | F-04 | 1 | AC-14 / TEST-14 |
| BR-04 | F-03, F-04 | 1 | AC-09, AC-15 / TEST-09, TEST-15 |
| BR-05 | F-03, F-04 | 1 | AC-09, AC-16 / TEST-09, TEST-16 |
| BR-06 | F-04 | 1 | AC-12 / TEST-12 |
| BR-07 | F-05 | 1 | AC-22, AC-23 / TEST-22, TEST-23 |
| BR-08 | F-06 | 1 | AC-24, AC-28 / TEST-24, TEST-28 |
| BR-09 | F-06 | 1 | AC-26 / TEST-26 |
| BR-10 | F-04, F-06 | 1 | AC-08, AC-19, AC-27 / TEST-08, TEST-19, TEST-27 |
| BR-11 | F-02, F-04 | 1 | AC-06, AC-07 / TEST-06, TEST-07 |
| BR-12 | F-02 | 1 | AC-08 / TEST-08 |
| BR-13 | F-16, F-17 | 2 | AC-46, AC-49 / TEST-46, TEST-49 — PASS |
| BR-14 | F-04 | 1 | AC-15, AC-16, AC-17, AC-30 / TEST-15, TEST-16, TEST-17, TEST-30 |
| BR-15 | F-04 | 1 | AC-11, AC-12 / TEST-11, TEST-12 |
| BR-16 | F-04 | 1 | AC-17 / TEST-17 |
| BR-17 | F-04 | 1 | AC-20 / TEST-20 |
| FR-21 | F-06 | 1 (Lab 7 CR-01) | AC-31, AC-35 / TEST-33, TEST-37, TEST-38 |
| BR-18 | F-06, F-07 (points) | 1 (Lab 7 CR-01) | AC-31..AC-34, AC-36 / TEST-33..TEST-36, TEST-39 |
| NFR-01 | F-01 | 1 | AC-03, AC-19 / TEST-03, TEST-19 |
| NFR-02 | F-01 | 1 | AC-05 / TEST-05 |
| NFR-03 | F-04 | 1 | AC-10, AC-18 / TEST-10, TEST-18 |
| NFR-04 | F-01 | 1 | AC-02 / TEST-02 |
| NFR-05 | F-14 | 2 | AC-50 / TEST-50 (median of 5: menu ~2 ms, orders ~3 ms vs < 500 ms target) — PASS |
| NFR-06 | F-14 | 2 | AC-51 / TEST-51 automated in Playwright at 360 px (scrollWidth ≤ clientWidth) + screenshots evidence/sprint-2/360px-*.png — PASS |
| NFR-07 | F-15 | 3 | planned; contract written in that sprint |
| BR-19 | F-07 | 2 | AC-40, AC-41 / TEST-40, TEST-41 — PASS |
| BR-20 | F-18 | 2 | AC-43 / TEST-43 — PASS |
| BR-21 | F-08 | 2 | AC-44 / TEST-44 — PASS |
| BR-22 | F-09 | 2 | AC-45, AC-46 / TEST-45, TEST-46 — PASS |
| BR-23 | F-10 | 2 | AC-47, AC-48 / TEST-47, TEST-48 — PASS |
| BR-24 | F-17 | 2 | AC-49 / TEST-49, TEST-U03 — PASS |

Sprint 2 (updated 10 Dec 2026): every Sprint 2 FR/BR/NFR above maps to an AC and an executed test; results are from the sprint-2 release candidate (server 69/69, client 33/33, E2E 4/4, 0 skipped). TEST-50 is an automated timing check on the seeded test database, not a production load test.

Coverage gap: none for Sprint 1 (every Sprint 1 FR/BR/NFR has at least one AC and test). Later-sprint rows have a feature and sprint now; their AC and tests are written when each contract is elaborated. Approved changes: none yet (see the contracts revision history).