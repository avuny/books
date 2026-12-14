# Workflow: initiate and plan a repository-level project

Use for a new multi-phase initiative, cross-module capability, major integration, major refactor or any request that needs coordinated docs and multiple assignable issues. For a small change within an existing module/issue, use the module's existing plan.

Follow this order. Do not skip repository discovery or start code before the plan/issue gate.

## Phase 0 — Repository and workstream audit

Open .agents/skills/repository-analysis/SKILL.md.

1. Read root and relevant nested AGENTS.md, rules, skills and workflows.
2. Inspect docs indexes, feature registry, specs, plans, progress, tests, ADRs and package TODOs.
3. Trace the existing implementation: contracts, routes, services, repositories, schema, migrations, seeds, clients, UI, jobs, integrations and tests.
4. Search GitHub issues, PRs and branches for existing or in-progress work. Check assignees and area/bot ownership.
5. Produce an evidence-backed current-state matrix: implemented / partial / planned / in progress / blocked / unknown.
6. Record reusable components, source-of-truth owners, gaps, risks and owner decisions.

**Gate 0:** no undocumented assumption about existing behavior, active work, source ownership or migration safety remains. Explicitly list unknowns.

## Phase 1 — Scope and architecture

Open .agents/skills/project-planning/SKILL.md.

Define:
- problem/outcome, goals and non-goals;
- organization/tenant and domain boundaries;
- source-of-truth ownership and shared capabilities;
- platform/channel consumers;
- security, entitlements and scope dimensions;
- accounting/inventory/data effects and external integration boundaries;
- risks, assumptions and owner decisions.

Create/update ADR or architecture document for cross-module decisions. A channel (web, mobile, POS) must not accidentally own a global domain capability.

**Gate 1:** clear ownership, invariants and approved/open decisions.

## Phase 2 — Synchronized documentation

Create/update the needed set using docs/templates/:
- architecture / ADR;
- module README and SPEC;
- IMPLEMENTATION-PLAN with stable phase/task IDs and dependency DAG;
- PROGRESS with verified current state, first Next action and evidence;
- TEST-PLAN mapping each acceptance criterion to named tests;
- feature registry and docs index links.

Cross-link documents. Avoid copies of a shared architecture in every module SPEC.

**Gate 2:** every requirement maps to a plan task and test; every plan task has a measurable gate.

## Phase 3 — Issue decomposition

Open .agents/skills/issue-decomposition/SKILL.md.

1. Search for duplicate/existing issues before creating anything.
2. Create an overall delivery tracker.
3. Create concept/module tracker issues only for independently governed workstreams.
4. Create one issue per bounded, assignable phase/task; split by owner/source domain/shared contract where needed.
5. Link parents/dependencies using issue numbers; ensure dependency graph is acyclic.
6. Include goal, scope/non-scope, exact docs, acceptance criteria, tests, Definition of Done, PR linking and handoff/resume instructions.
7. Read back every created issue to verify its actual issue number, links and checklists.
8. Synchronize all issue links into module PROGRESS and tracker tables.

Do not assign bots/humans or add bot labels unless Khaled instructs. Follow root AGENTS and 70-bot-coordination exactly. Assignment comes from Khaled, from the `bot:*` label or from the assignment board (#738); an issue that names nobody does not become an implied bot assignment.

**Gate 3:** the owner can assign issues independently; a new contributor can resume each issue without chat context.

## Phase 4 — Review the project plan

Review the plan and docs as one system:
- no circular dependencies;
- no duplicated module ownership or payment/stock/GL engines;
- all migrations have preflight/reconciliation/rollback gates;
- tests cover every AC;
- trackers/PROGRESS/issue IDs agree;
- current work and external dependencies are reused.

If major architecture decisions or scope change, update docs/issues before implementation.

**Gate 4:** plan and issue backlog are approved and synchronized.

## Phase 5 — Documentation PR

Use .agents/skills/branch-pr-lifecycle/SKILL.md for the planning/docs issue:
- one bounded docs branch from latest dev;
- PR targets dev and links the owning issue;
- include docs inventory, cross-links, validation and what was not tested;
- no code/migration/permission changes unless separately scoped.

Review with .agents/skills/pull-request-review/SKILL.md. Merge under the repo's documented review authority. A docs plan is not implementation completion.

## Phase 6 — Implementation handoff

After the plan baseline is available on dev:
- keep the initiative tracker and module trackers as indexes;
- assign bounded issues to bots/humans;
- use .agents/workflows/issue-delivery.md for each task;
- update PROGRESS, issue checklists and task PRs continuously;
- keep dependency gates and owner decisions visible.

## Output

Summarize:
- current-state audit and evidence;
- docs created/updated;
- architecture decisions and open owner decisions;
- tracker and issue links;
- first unblocked tasks;
- validation performed and limitations.

Never state that a plan, issue, branch or PR was created unless the repository confirms it.
