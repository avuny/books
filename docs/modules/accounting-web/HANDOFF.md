# Handoff for the local agent: accounting web

Read this first. It is short on purpose. Full detail: [SPEC.md](./SPEC.md), [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md), [TEST-PLAN.md](./TEST-PLAN.md).

## Job
Build the accounting web screens (chart, mappings, journals, periods, opening balances, four reports) in `apps/web`, plus the backend additions B1 to B9 in the plan. Backend additions are authorized. Posting templates and report math do not change.

## Rules that bite
1. Follow `AGENTS.md` and `.agents/rules/*`. Small PRs to `dev`, one phase or step each, never to `main`. Docs fixes in separate commits.
2. Another person or agent reviews and merges. Do not merge your own PR (docs only excepted).
3. Server decides permissions; the web only hides controls (`useResourceAbilities`). New routes use `requirePermission` and filter by `orgId`.
4. Money is integer minor unit strings and BigInt. No floats. Dates are business dates, never converted to the browser timezone.
5. New strings in en and ar with key parity. Logical CSS properties, tokens only, light and dark.
6. Migrations take the next free number on `dev` at merge time (check `packages/db/drizzle/meta/_journal.json` and open PRs; as of 2026-11-29 0050 and 0051 are reserved by other PRs). Generate with `drizzle-kit`, never edit by hand. Backend tasks B1 to B8 should need none except possibly B2.
7. After a backend change run `pnpm api:generate` in `apps/web`.
8. CI is the authority for typecheck, integration and e2e (`docs/TESTING.md`). Run unit tests locally.
9. Report accounting changes in `docs/features/REGISTRY.md` and PROGRESS.md in every PR.

## Do not build these until the owner answers (SPEC section 9)
D2 a new `post:accounting` permission or any change to who can post. D3 a server rule blocking manual lines to control accounts (a client hint is fine). D4 reopening a period. D5 year end close (write a proposal first). D6 any rule that makes posting fail when no period exists (this would break sales and purchasing postings). If you hit a case that needs one, stop and ask.

## Dashboard collision
A separate bot builds the dashboard (issues #216 to #221, `docs/modules/dashboard/`). Keep route names under `accounting/reports/*` exactly as in SPEC 3 (dashboard cards link to them). Create or reuse the single money formatter in `apps/web/src/features/lib/money/`. Rebase before editing `apps/web/src/i18n/resources.ts`. Report response changes must be additive.

## Order
W0 foundations, then W1 (chart, mappings) and W2 (journals, B1, B4) in parallel, then W3 (periods, opening balances, B2, B3 part 1), W4 (reports, B5, B6, B8), W5 (hardening, B9). Each phase has its tests and acceptance in the plan and TEST-PLAN.

## Known limits to show in help text, not fix here
Credit notes reverse revenue only (no stock or cost side); purchase return, advances and landed cost have no accounting caller yet.

## Launch prompt (paste to the local agent)
```
You are working in the avuny/books repo (branch from dev). Read AGENTS.md, .agents/rules/*, then docs/modules/accounting-web/HANDOFF.md and follow it. Implement phase W0 first: the accounting route area, the accounting-module feature skeleton, the shared money formatter and the sidebar flag removal, with tests, as one PR to dev. Do not build anything in the "Do not build until the owner answers" list. Do not touch dashboard files. Check the _journal.json before any migration. When W0 is done, report the PR link and the tests you ran, then continue with W1 and W2 as separate PRs.
```
