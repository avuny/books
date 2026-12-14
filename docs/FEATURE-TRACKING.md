# Feature tracking, monitoring and documentation

Goal: any agent or developer can create, resume, refactor or audit a module from files alone, and the owner can see status at a glance.

## 1. Source of truth per question

| Question | Where |
|---|---|
| What is this module meant to do? | `docs/modules/<name>/SPEC.md` (versioned, changes only through a recorded deviation) |
| What is the order of work and what is done? | `docs/modules/<name>/PROGRESS.md` (task table, gates, verification log, decision log, Next action) |
| How is it tested? | `docs/modules/<name>/TEST-PLAN.md` |
| What is the status of everything? | `docs/features/REGISTRY.md` (one row per module) |
| Why was a decision made? | decision log in PROGRESS.md; cross-module ones in `docs/decisions/NNNN-title.md` |
| What is broken? | GitHub issues labeled `bug`, with the audit id or test name; audits in `docs/audits/` |
| Build order across modules | `docs/modules/COMMERCE-IMPLEMENTATION-PLAN.md`, `docs/modules/IMPLEMENTATION-PLAN.md` (SaaS) |

## 2. Lifecycle of an initiative or module

1. **Analyze**: for an existing repository, run `.agents/skills/repository-analysis/SKILL.md` and `.agents/workflows/project-kickoff.md`. Inspect instructions, code, schema/migrations, tests, docs, issues, PRs and branches. Record evidence and current state before proposing architecture.
2. **Propose**: copy `docs/templates/MODULE-SPEC.md` for a bounded module, or create an initiative-level architecture/ADR plus separate module SPECs for cross-cutting work. Add a REGISTRY row with status `proposed`.
3. **Plan**: copy `IMPLEMENTATION-PLAN.md`, `MODULE-PROGRESS.md` and `TEST-PLAN.md` templates. Establish stable phase/task IDs, dependency DAG, gates and acceptance-criterion-to-test mapping. Status `planned`.
4. **Track**: use `.agents/skills/issue-decomposition/SKILL.md` to search prior work and create an overall tracker, optional concept trackers and one issue per bounded task. Link issue numbers back to plans and PROGRESS. Keep assignment under owner/fleet control.
5. **Build**: use `.agents/workflows/issue-delivery.md` for each assigned issue. Use `.agents/workflows/new-module.md` for the module implementation sequence after the spec and issue are ready. Status `in-progress`. One bounded task/issue per normal PR.
6. **Gate**: a phase ends only when every gate item is ticked with evidence (command and result) in the verification log. A draft/open PR is In Review, not Done.
7. **Ship**: implementation PRs are reviewed and merged to dev under root AGENTS; all required tests/reconciliation/locales are evidenced, trackers/PROGRESS are synchronized and registry status is updated. Production/main release remains owner-controlled.
8. **Change later**: update SPEC first (new version line and a Deviations entry), then plan/progress/test plan, issues and code. Refactors add a PROGRESS section "Refactor YYYY-MM-DD" with reason and guarding tests.

## 3. Rules for agents

- For multi-phase or cross-module work, read the analysis and project-kickoff workflows before implementation. For a bounded module, read AGENTS.md, the assigned issue, SPEC and PROGRESS before editing.
- Search current code, docs, issues, PRs and branches before creating a new feature, task or branch. Reuse the owning service and active issue.
- Follow root AGENTS.md and `.agents/rules/70-bot-coordination.md` for ownership, assignment, bot labels and merge authority. A bot begins only where its `bot:*` label, its assignee or its row on the assignment board (#738) names it; an issue that names nobody does not authorize a bot to begin.
- Never tick a task without evidence. Never silently change SPEC; log a deviation.
- Update PROGRESS Last updated, issue/PR links, counts, status board, verification log and Next action in the same PR as the implementation.
- One bounded issue per task and normally one PR per issue; large initiatives use trackers plus child task issues.
- Do not edit another module's tables or services directly; use its exported service or create a coordinated issue.
- Open questions go into the decision log marked open with a recommendation; owner decisions are not assumed approved.

## 4. Monitoring

Tracking in production, in order of effort:

1. **Cloudflare**: `observability.enabled` is already on for the API worker. Keep structured logs (`packages/logger`) with `requestId`, `orgId`, `userId`, route and error code. Never log secrets or tokens.
2. **Error tracking**: add Sentry (or similar) to the worker and the web app, tagged with release (git sha) and org id. Alert on new error groups and on 5xx rate.
3. **Uptime and smoke**: `/api/health` check every minute from an external monitor, plus the post-deploy smoke test (TESTING-PLAN section 6) and a scheduled run once a day.
4. **Business invariants** (nightly job, per org): stock projection equals sum of stock movements; journal entries balance; AR/AP subledger equals control account; no document in `posting` state for over 10 minutes. Failures write to the activity log and alert. Wired today: inventory costing at `47 3 * * *` (`COSTING_RECONCILIATION_CRON`, invariants I1-I7) and assembly orders at `13 4 * * *` (`ASSEMBLY_RECONCILIATION_CRON`, invariants I1-I6). Both are read only and log failures with the organization and the failing invariant ids; nothing is repaired and no activity row is written.
5. **Audit trail**: every mutation writes an activity-log entry; module TEST-PLAN checks it.
6. **Feature usage**: log a `feature.used` event per module action (counts only) to see adoption and feed the SaaS feature gate.
7. **CI health**: tests.yml required on PRs; flaky e2e are fixed or quarantined with an issue in one week.

## 5. Documentation duties per change

- User-facing text only in contracts locales (en and ar).
- API: OpenAPI is generated; run `pnpm openapi:generate` and `pnpm api:generate`, commit the output.
- A short module README is optional; SPEC and PROGRESS remain the core module documents. Keep any README as a short reading-order/ownership entry point.
- A project/initiative PR updates the architecture, specs, plans, tests, tracker issues, docs index and feature registry where applicable.
- Every implementation PR updates issue, PROGRESS, TEST-PLAN and package TODOs where required; use `.github/PULL_REQUEST_TEMPLATE.md`.
- Changelog: Conventional Commits drive `scripts/release.sh`.


## Shared UI-kit capabilities

Shared UI capabilities owned by `packages/ui` are documented under `docs/ui/<capability>/`, not in the product module registry. Each capability folder contains a short README, SPEC, implementation plan, progress tracker and test plan. The SPEC covers user-visible behavior and the developer-facing component API/boundaries. Link new capability docs from [docs/README.md](README.md). Keep consumer copy in the appropriate feature locale files; do not move domain validation, business rules or money conversion into the shared UI package.

Current capability plans:
- [Numeric calculator field](ui/numeric-calculator/README.md) — reusable calculator panel plus React Hook Form numeric-field wrapper; specification and delivery plan are documented, implementation has not started.
