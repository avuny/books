# Test plan: dashboard

Runs in CI (integration and e2e need the test database, see `docs/TESTING.md`).

## Unit
- Range parsing: presets, custom, clamp to 24 months, timezone boundaries (month edge at midnight in `Africa/Cairo` and in a UTC organization).
- Percent change in basis points: normal, negative, zero base returns null, rounding.
- Widget registry: every `requires` key exists in the permission catalog; every route has an entry; every widget has en and ar labels; product module key is valid.
- Series filter: a mixed widget returns only the allowed series; total excludes hidden rows.

## Integration (real database)
| Test | Covers |
|---|---|
| Owner, managed with no roles, managed with single read, portal, non member against `/layout` and each widget | AC1, AC2, AC6 |
| Explicit deny beats allow from another role | AC3 |
| Evaluator unit test: a record scoped allow does not satisfy a collection check; a record scoped deny does not block it (documents the known gap) | AC5 |
| Every widget response has `scope: organization` | AC13 |
| Second currency invoice excluded from receivables card, counted in the note | AC14 |
| Composite widgets omitted or relabeled when one input permission is missing | AC15 |
| Module state not `enabled`: omitted from layout, 403 on direct widget call; the module's own API still answers (documented) | AC7 |
| Two organizations with different data: user A never sees B totals | AC8 |
| Each money widget equals its source report for the same range | AC4 |
| Posted, draft and reversed invoices and bills | AC11 |
| Zero previous period gives null percent | AC10 |
| Response body inspection for the sales clerk role: no profit, cash, purchase or stock fields anywhere in any widget response | AC2 |

## Web and e2e
- Component tests for each widget state: loading, empty, error, data.
- Playwright at 360, 768 and 1280 px, light and dark, en and ar (RTL): no horizontal scroll, charts visible, tooltips reachable by tap and keyboard. Screenshots stored as CI artifacts and reviewed.
- Role based e2e: owner and a limited role see different widget sets on the same org.
- Axe accessibility scan on the page.

## Manual
- Visual review against the chosen direction by the owner after phase 4.
