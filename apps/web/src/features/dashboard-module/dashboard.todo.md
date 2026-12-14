# Dashboard web

## Task overview
Phase4 of docs/modules/dashboard. Server-filtered widgets, independent states, exact money, en/ar and responsive visual proof.

## In progress
- [ ] Client boundary and exact display foundation, 2026-11-30 08:58 Cairo.

## Completed
- [x] Regenerated client locally after rebuilding contracts/db/entitlements. Generated artifacts are ignored by the repo.
- [x] API boundary uses generated dashboard hooks; validates scope/widget contracts and does not turn missing values into zero.
- [x] Exact BigInt minor-unit and basis-point formatting, Latin digits for Arabic.
- [x] Eight focused tests pass; web tsc passes locally, 2026-11-30 08:59 Cairo.

## Pending
- [x] Header, period/compare URL state, KPI row (slice D1).
- [ ] Chart/table, attention, aging, stock, activity, cash breakdown.
- [x] Custom range picker: from/to in the URL, same validation as the server.
- [ ] Per-widget denied/error/empty/loading states and drill-down callback mapping.
- [x] Organization details moved to /organization/$orgId/details, linked from the header.
- [ ] en/ar, both themes, widths360/768/1280, axe and role e2e with inspected screenshots.

## Verification
VITE_API_URL=http://localhost:3000 pnpm --filter @avuny/books-web exec vitest run src/features/dashboard-module:8 passed.
NODE_OPTIONS=--max-old-space-size=1400 pnpm --filter @avuny/books-web typecheck:passed.

## Next
Land this non-visual foundation, then first rendered KPI/header slice with actual pixel inspection. No UI completion claimed.
