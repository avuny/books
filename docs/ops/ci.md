# CI: what runs when

| Event | `tests.yml` | `captures.yml` | `deploy.yml` |
|---|---|---|---|
| Pull request | full matrix | UI paths only | build and preview |
| Push to `dev` | smoke subset | not triggered | not triggered |
| Push to `main` | full matrix | not triggered | deploy |
| Nightly, 02:00 UTC | full matrix on `dev`, dispatched by `nightly-dev.yml` | not triggered | not triggered |

## The smoke subset is not a cheaper suite

On a push to `dev`, `tests.yml` runs the unit tests, the schema drift check and both integration
jobs, which read a real database (`integration` and `platform-integration`). What it skips is the
six-way `e2e` shard matrix, because the pull request that just merged ran exactly that on the same
tree.

The subset keeps the database on purpose. A smoke run that skipped Postgres would be a different
suite with a reassuring name: fake-repository tests are what let the duplicate-column bug through
in the first place (#1051).

## Why a nightly on dev

A pull request run proves one branch, and a merge run proves that branch again on `dev`. Neither
proves two merges are correct together. The nightly runs the full matrix on `dev`, so a pair that
is each fine and wrong together surfaces within a day instead of at the next release.

`nightly-dev.yml` lives on the default branch because a schedule only fires there, and it
dispatches `tests.yml` with `ref: dev` rather than checking dev out itself. `workflow_dispatch` is
the one event `GITHUB_TOKEN` can raise that still starts a workflow.

## A red nightly reaches someone

The nightly dispatches `tests.yml` on `dev` and then waits for that run (`gh run watch --exit-status`), so its own job is green only when the suite is. When the run fails it opens an issue titled `Nightly dev suite failed: <date>`, labelled `bug`, with the run link and the names of the failing jobs, and comments that issue on Fleet Sync #479, which the coordinator reads at the start of every pass. If the dispatch step itself fails before a run exists, the same issue opens with the workflow link instead.

That is the price of the trade above: a push to `dev` no longer runs the e2e shard matrix, so the nightly is the only place the full matrix runs against `dev`. The trade is worth making only because a red nightly lands where someone reads it the next morning. If that arrangement is ever dropped, the trade has to be revisited rather than left implicit.

## What was measured before the change

`tests.yml` ran 411 times on 2026-12-07, 65 of them pushes to `dev` (counted from the API with
`event=push&branch=dev`). Each of those ran four jobs plus the six e2e shards. Under this change a
dev push runs the four, so the shard matrix stops being re-run about 65 times a day, and the
nightly adds one full run a day.

Concurrency was already correct before this change: every workflow is keyed
`${{ github.workflow }}-${{ github.ref }}`, `captures.yml` cancels superseded runs everywhere, and
`tests.yml` and `deploy.yml` deliberately never cancel a push to `dev` or `main`.
