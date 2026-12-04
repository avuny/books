# Web e2e: where the time goes

The `Web e2e tests` job is the long pole in CI. This page records the measurements, the cause, and
the rule for changing a limit.

## Measured

Failed job on #639, run 47269666081, job 144829005741, commit `c315b7e9`:

| Step | Minutes |
|---|---|
| setup, `pnpm install`, test database | 0.8 |
| build the server and its workspace packages | 1.5 |
| `books-web api:generate` | 0.1 |
| `playwright install --with-deps chromium` | 0.3 |
| `pnpm --filter @avuny/books-web e2e` | **31.5** |
| job total | 34.3 |

Other runs the same day: 18.3 minutes of tests with a 9.7-minute browser install (run 47255197746),
22.8 minutes on dev (run on `38a619e9`). The install is unpredictable and never cached; the suite is
18 to 31 minutes depending on load.

## Why the suite is that long

About 205 tests run on 2 workers with `fullyParallel`, and every test registers its own user against
the real API and a real database, so nothing can be stubbed away. `retries: 1` in CI means every
failure is paid twice.

The three heaviest journeys each take 20 to 40 seconds and were the first to fail while the job limit
was 30 minutes and the test limit was Playwright's 30-second default:

- `apps/web/e2e/specs/hr-leave.e2e.ts` - the request-to-approval journey: creates an organization,
  enables modules, creates an employee, a leave type and a balance, invites a second user, drives two
  browsers, then polls the API for the balance.
- `apps/web/e2e/specs/data-import-history-filters.e2e.ts` - uploads real files and waits on filtered
  empty states.
- `apps/web/e2e/specs/data-import-items.e2e.ts` - uploads a CSV, maps columns, waits for the import.

Their assertions were right; they were being killed on the clock.

## The stopgaps, and why they are labelled that way

Khaled's preference is faster tests, not higher limits. Two limit changes are in place so PRs do not
stall while the real work happens, and both link to #644:

- Web e2e job limit 30 -> 45 minutes (#641, merged `df55ec01`).
- Playwright test timeout 30 -> 90 seconds (#643).

Neither is the fix. Both go back to 30 when the suite is reliably under 12 minutes.

## The fix (#644)

1. Cache `~/.cache/ms-playwright` keyed on the `@playwright/test` version.
2. Shard the suite (`--shard=N/M`) and raise `workers` from 2 towards the runner's 4 vCPU.
3. Make the three journeys cheaper: seed through the API where the UI is not the subject, drop steps
   no assertion needs.
4. Then restore the limits.

## Measuring it again

`GET /repos/avuny/books/actions/jobs/<job_id>` returns every step with `started_at` and
`completed_at`; the Playwright report artifact has per-test durations. Quote both in any issue that
proposes another limit change.
