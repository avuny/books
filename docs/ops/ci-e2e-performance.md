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

## Where the 17.8 minutes actually go (6 December 2026)

Measured on run 47696451100 (`3fa3d7e6`), a fully green run. Per-job wall time from the Actions
API, and per-spec test time summed from the last attempt of every test in each shard's Playwright
JSON report.

| Shard | Spec files | Test time | Job wall time |
|---|---|---|---|
| 1/4 | 17 | 18.18 min | 12.38 min |
| 2/4 | 34 | 27.23 min | **17.82 min** |
| 3/4 | 6 | 10.33 min | 8.68 min |
| 4/4 | 8 | 12.52 min | 9.82 min |

Total test work: 68.3 minutes across 62 spec files. The run's length is shard 2 alone; the other
three finish and sit idle.

Wall time is close to `test time / 2 workers + 4.3 minutes`. Checked against all four shards:
18.18/2+4.3 = 13.4 (actual 12.4), 27.23/2+4.3 = 17.9 (actual 17.8), 10.33/2+4.3 = 9.5 (actual 8.7),
12.52/2+4.3 = 10.6 (actual 9.8). The 4.3 minutes is checkout, install, the database, the server
build, `api:generate` and the browser install, paid once per shard.

So the cost has two parts, and neither is the suite being slow:

- **The split is unfair.** Contiguous chunks of equal test count give shard 2 twice shard 3's work.
  Equalising test time to 68.3/4 = 17.07 minutes per shard puts every job at about
  17.07/2+4.3 = **12.8 minutes**.
- **The fixed setup is paid four times.** 4.3 minutes x 4 is 17 minutes of the run that no test
  reduction touches. Workers are the other lever: at 3 workers balanced shards predict about 10
  minutes, which is the under-12 target, but four workers already fails the import staging step
  (#700), so the worker change waits on that.

## The rebalanced split, measured (6 December 2026)

The 12.8-minute prediction above was tested. #881 replaced contiguous `--shard=N/4` chunks with
`shard-plan.json` assigned longest-first, and the same runner type with the same two workers was
measured before and after:

| Shard | Before (run 47696451100) | After (run 47701434410) |
|---|---|---|
| 1/4 | 12.38 min | 14.27 min |
| 2/4 | **17.82 min** | 13.72 min |
| 3/4 | 8.68 min | 11.70 min |
| 4/4 | 9.82 min | 14.30 min |

The critical path went from 17.82 to **14.30 minutes**, and the spread between the fastest and the
slowest shard from 9.14 minutes to 2.60. Every shard now finishes within about two and a half
minutes of the others instead of one shard deciding the length of the run.

**It came in above the 12.8 prediction, and this doc should say so.** The reason is visible in the
table: each shard now carries 13.7 to 14.3 minutes of wall time, so the work moved rather than
disappeared. Total test time on that run is higher than the 68.3 minutes measured on `3fa3d7e6`,
which is expected because the suite grew between the two runs (`destructive-contrast.e2e.ts` and the
sales-return specs are in it now). A prediction taken from an older table cannot hold when the table
underneath it is stale.

What that means for the next step: refresh `shard-plan.json` from the artifacts of a run that
includes the grown suite, then re-measure. The prediction from a refreshed table is the number to
hold the next change to, not 12.8. Workers remain the other lever, and they still wait on #700.

## How the assignment works

`apps/web/e2e/shard-plan.json` records each spec's measured duration in seconds.
`scripts/e2e-shard-plan.mjs` assigns them longest-first into the emptiest shard, which is what puts
every shard within 0.1 minutes of 16.9 in the current table. The workflow runs that file list per
shard instead of `--shard=N/4`.

The guard is `--check`: it fails the job when a spec file on disk has no measured duration, or when
the table lists a file that no longer exists. A new spec therefore cannot silently stop running, and
a stale table is a red build rather than a quiet skew.

Refresh after a run that changes the suite's cost:

```
gh run download <run-id> -n playwright-report-1 -n playwright-report-2 -n playwright-report-3 -n playwright-report-4 -D /tmp/pw
node scripts/e2e-shard-plan.mjs --write /tmp/pw/*/results.json
node scripts/e2e-shard-plan.mjs --table      # what the next run will look like
```

A single spec can exceed a shard's share on its own: `primary-hover.e2e.ts` is 7.7 minutes of one
file. That is comfortable against a 17-minute share but it caps the shard count, because at eight
shards the share is 8.5 minutes and one file fills a shard.

## Shards: six, at two workers

The duration table reached 73.6 minutes of test work for 63 spec files. Run 47720025477 put the four
shards at 15.48, 14.82, 13.43 and 12.15 minutes of job wall time, with about 4.3 minutes of that
being setup, so rebalancing four shards cannot go below roughly 18.4/2 + 4.3 = 13.5 minutes however
even the split is.

Workers do not scale on one runner. #894 ran the same suite at three workers per shard and measured
13.05, 13.88, 14.05 and a red 15.90 against 15.48, 14.82, 13.43 and 12.15 at two, with
`data-import-items`, `data-import-units-update` and `sales-order-tax` failing twice on the shard that
ran out of time. Three browsers, one API and one database on four cores is the same saturation that
made four workers fail in #700. The workers stay at two.

Shards are the lever, because each one is its own runner with its own database. Six shards hold
12.24 to 12.31 minutes of tests each in the current table, which is 6.15 minutes at two workers and
about 10.5 minutes of job wall time, against 15.48 for the worst shard today. No test changed,
skipped or retimed, and the required-check names are the only thing that moves: nothing on `dev` or
`main` requires them (#700 recorded the same).

Eight shards would predict about 8.9 minutes, and the reason to stop at six is the single-file floor:
`primary-hover.e2e.ts` is 7.7 minutes of tests on its own, so at eight shards one file is most of a
shard's share and the split stops being able to balance.

## The table, refreshed on a quiet run

Run 47733735447 on `9520fdee` was the only Tests run in flight, so its reports are the first quiet
measurement since the suite grew: 75.81 minutes of tests for the same 63 spec files, about 3% above
the 73.62 in the table it replaced, which is the drift this page says to re-measure rather than
assume. Six shards now hold 12.60 to 12.69 minutes each, and that run's worst shard was 11.87
minutes of wall time for the whole workflow.

The same run is the confirmation that six shards meet the under-12 target without changing a test:
11.87, 11.63, 10.53, 9.12, 8.03 and 7.28 minutes across the six shards, against 15.48 for the worst
shard at four.

## Ten shards, because the table grew past what six hold

The table reached 107.1 minutes of test work for 84 spec files (up from 73.6 for 63), so six shards
hold 17.9 minutes of tests each: 8.9 at two workers, about 12 minutes of job wall time. Measured
across 18 shard jobs in three runs on 2026-12-16 (49789274095, 49799485771, 49814991614), a shard
job ran 12.7 minutes at the median and up to 19.3, of which 9.7 minutes were tests and 3.1 were the
setup every shard repeats: `pnpm install`, the workspace and server builds, `api:generate` and the
Playwright browser cache. The slowest job in every run sampled was an e2e shard, so a shard is the
run's length.

Ten shards hold 10.7 minutes each, about 5.8 at two workers. The single-file floor still applies and
now sets the worst shard: `primary-hover.e2e.ts` is 7.3 minutes on its own, so the shard that
carries it cannot go below about 7.3 + 3.1 = 10.4 minutes whatever the packer does.

Measured on a dispatch of the branch (run 49841370628, full tier, every job green): the ten shard
jobs took 8.4, 8.5, 8.8, 8.8, 8.9, 9.7, 9.7, 9.8, 12.4 and 13.1 minutes - median 9.3, worst 13.1,
against 12.7 and 19.3 at six. A shard waited 0.4 to 5.6 minutes for a runner, median 3.9, which is
no worse than the 5.3 the six-shard layout waited. The run took 17.2 minutes end to end.

The floor turned out to be a bound rather than a forecast: two shards ran 12.4 and 13.1 against a
10.7 plan, and this page does not yet explain either. The next measurement should look at those two
rather than at the count, because going past ten buys little while the floor and the 3.1-minute
setup are most of a shard's share.

The setup is the next lever rather than more shards. It is paid once per shard, ten times now, and
most of it is the server build the browser suite needs but which does not change between shards.

The matrix list and the job name move together, and `scripts/gate-required-checks.mjs` expands the
required names from the inline matrix list, so the gate needs no code change. Its expectation file
`scripts/gate-required-checks.expected.json` does change, which is the designed tripwire: the gate's
idea of "the suite ran" is regenerated deliberately with `--write` rather than drifting away from the
suite. No test changed, skipped or retimed: `node scripts/e2e-shard-plan.mjs --check` reports 84 specs across ten shards at 10.6 to
10.7 minutes each.

## Twelve shards, and one turbo cache saver (23 December 2026)

The duration table grew again: 117.75 minutes across 95 specs, so ten shards hold 11.8 minutes
each. Ten criterion-7 samples on #1605 (ready heads, 23 December) put the median ready run at
18.8 minutes against the ~15 target; the slowest shard job ran 14.3 to 16.3 minutes and Web e2e
start stagger reached 13.4 minutes under fleet queueing (run 51338218441). The queue is fleet-wide
and this change does not pretend otherwise; what it cuts is the work the last-started shard still
carries. Twelve shards hold about 9.8 minutes each, roughly two minutes less test work on the
tail shard. The cost is two more jobs in the queue and two more copies of the fixed setup, about
1.6 minutes on a turbo cache hit and 3.3 on a miss (runs 51338218441 and 51316835673). The
samples after this lands are the verdict, and if the median does not move the remaining queue
source is named with that data, per #1605 criterion 7.

The same change stops every shard racing to save the same per-sha turbo cache key. The repository
cache sat at 10.77 GB against the 10 GB limit, so saves evicted each other and shards rebuilt the
server instead of restoring it (106 seconds against 1 second on a hit). Every shard now restores;
only shard 1 saves. No test changed, skipped or retimed: `node scripts/e2e-shard-plan.mjs --check`
reports 95 specs across twelve shards at 9.8 to 9.9 minutes each, and the gate's required-check
expectation was regenerated deliberately for the `(N/12)` names.
