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

## Measured per-file cost (5 December 2026)

Taken from the Playwright JSON in run 47477331197 (`dab84b89`): shard 1 job 145539800139, shard 2
job 145539799803. Test time only, summed from each test's result durations, so it excludes the
database reset, the builds and the browser install.

Shard 1 held 37 files and 38.3 minutes of tests. Shard 2 held 17 files and 19.9 minutes.

| File | Test time |
|---|---|
| `assembly-order.e2e.ts` | 462s |
| `dashboard-matrix.e2e.ts` | 281s |
| `purchasing-tax.e2e.ts` | 270s |
| `assembly-order-reports.e2e.ts` | 240s |
| `bill-of-materials.e2e.ts` | 188s |
| `sales-order-tax.e2e.ts` | 174s |
| `tax.e2e.ts` | 150s |
| `assembly-cost-type.e2e.ts` | 143s |
| `hr-attendance.e2e.ts` | 118s |
| `hr-leave.e2e.ts`, `dialog-layouts.e2e.ts` | 97s each |
| the six `data-import-*-update` specs | 47-54s each |

The long pole is no longer the data-import journeys the earlier section names. It is the screenshot
matrices, and they are uniform: all 16 tests in `assembly-order.e2e.ts` take 23-37 seconds, so the
cost is per test rather than a cold start. Each variant of each test creates an organization, seeds
it through about ten API creates, and then runs two to four navigations, two axe scans and three to
five screenshots.

### Why two shards were lopsided

Playwright splits the ordered test list into contiguous chunks of equal test count, not equal
duration. The alphabet's first half carries every assembly and dashboard matrix, so shard 1 got 38.3
minutes of tests against shard 2's 19.9. Reproducing that contiguous split from the measured
durations predicts a longest shard of 25.1 minutes at three shards, 19.8 at four and 17.5 at five;
the prediction for two shards (38.0 / 20.0) matches the run, which is why the shard count is the
lever rather than the worker count. The workflow now runs four.



Khaled's preference is faster tests, not higher limits. Two limit changes are in place so PRs do not
stall while the real work happens, and both link to #644:

- Web e2e job limit 30 -> 45 minutes (#641, merged `df55ec01`).
- Playwright test timeout 30 -> 90 seconds (#643).

Neither is the fix. Both go back to 30 when the suite is reliably under 12 minutes.

## The fix (#644)

1. Cache `~/.cache/ms-playwright` keyed on the `@playwright/test` version.
2. Shard the suite (`--shard=N/M`), sized from measured test time rather than test count, and raise
   `workers` from 2 towards the runner's 4 vCPU. Four shards as of 5 December; workers stay at 2
   because four fails the import staging step (#700).
3. Make the three journeys cheaper: seed through the API where the UI is not the subject, drop steps
   no assertion needs.
4. Then restore the limits.

## Measuring it again

Every e2e job now prints its own breakdown. The shard step writes the Playwright JSON report, and
`scripts/e2e-slowest.mjs` turns it into the slowest files and the slowest tests in the job summary,
so a shard's cost is visible without downloading the HTML report.

For the job-level picture, `GET /repos/avuny/books/actions/jobs/<job_id>` returns every step with
`started_at` and `completed_at`. Quote both in any issue that proposes another limit change.

Measured on run 47556500609 (dev `6fc0a821`, 5 December): the Playwright steps were 10.2, 12.1, 8.5
and 7.7 minutes for shards 1 to 4, with about 2.7 minutes of setup per job and about 9 minutes
between the run starting and the first e2e job starting. Shard 2 is past the "every shard under ten
minutes of tests" the four-shard split was sized for, so the split needs re-measuring rather than
another limit change.
