# HR suite: shared test plan

Follows `docs/TESTING-PLAN.md` section 4 and `docs/templates/TEST-PLAN.md`. Each module adds its own TEST-PLAN with an AC table.

## Layers
- Unit: calculation (payroll, accrual, evaluator, day counting), status machines, scope functions.
- Route integration (real DB): every endpoint, permission matrix, organization isolation, sensitive-field masking.
- e2e (browser): one happy path and one error path per module, en and ar, RTL, dark and light, axe, screenshots inspected after animations settle.
- Contract: locale parity (en and ar), error code coverage.

## Shared matrix tests (written once in module 01 and reused)
| Test | Proves |
|---|---|
| sensitive-fields.matrix | AC-H2: no sensitive field without `read_sensitive` in any list, detail, export or log |
| sensitive-read audit (#464) | One required `<resource>.sensitive_read` activity-log entry per unmasked disclosure (detail, list per row, write responses), metadata exactly `{ grant, surface }`; none when masked, denied or 404; a failed entry masks the response. Proof is integration DB-row assertions — screen-less, see `security/TEST-PLAN.md` |
| isolation.matrix | AC-H3: id guessing across organizations fails for read, list, update, delete |
| scope.matrix | own, direct reports, all |
| feature-switch.matrix | AC-H1: off refuses writes, on restores, grants survive |
| audit.matrix | AC-H5: every state change writes an activity-log row without sensitive values |
| locale-parity | AC-H6 |

## Payroll and rules (module 05 and 06)
- Hand-computed fixtures with TEST rates only. Flat, capped, progressive, exempt.
- Reproducibility: change rule data after a run and recompute the payslip from stored lines.
- Journal balance and idempotent posting.
- Forbidden-literal test: the HR source tree contains no real statutory figure list (list kept in the test file).

## Performance
- Payroll calculation and attendance month views are measured on a seeded organization (hundreds of employees). Record timings. Do not raise timeouts without measurement.
