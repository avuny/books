---
name: project-planning
description: Turn a repository-backed request into a coherent, cross-linked specification, implementation plan, progress tracker, test plan and delivery sequence.
---

# Project Planning Skill

Use for multi-phase features, new modules, cross-module initiatives, architecture changes, integrations, major refactors or any request that must later be assigned to multiple bots/developers.

For an existing repository, run the repository-analysis skill first. For a small bounded change inside an established module, use its current spec and issue instead of creating an unnecessary project document set.

## Planning principles

- Plan the problem and domain boundaries, not a preferred UI or database table.
- Treat existing source code, existing specs and approved owner decisions as evidence; log discrepancies.
- Separate legal organization/tenant, module/domain ownership, shared infrastructure and channel/UI workflows.
- Define what each domain owns and what it must call rather than duplicate.
- Keep requirements, architecture, task order, test evidence and implementation status in separate, linked artifacts.
- Design tasks so a new contributor can resume them without chat history.
- Prefer a dependency DAG with explicit gates over a flat list of tasks.
- Keep owner decisions visibly open; a recommendation is not approval.
- Do not make a project plan into an unbounded mega-issue or one enormous PR.

## Required planning sequence

### 1. Scope and classify

Record:
- user problem and expected outcomes;
- initiative vs single module vs small feature vs refactor;
- in-scope and explicitly out-of-scope domains/platforms;
- actors, workflows and relevant integrations;
- target release/platform and non-functional requirements;
- assumptions and owner decisions.

For an underspecified but safely plannable request, proceed with clearly marked assumptions. Ask only for a decision that genuinely blocks safe progress.

### 2. Define domain ownership and boundaries

Produce a context/domain map. For each involved module, identify:
- data it owns;
- lifecycle and state transitions it owns;
- APIs/services it exposes;
- data it only consumes;
- events/side effects it emits;
- authorization/entitlement/tenant boundary;
- reporting and reconciliation responsibility.

Identify shared capabilities and single sources of truth. Do not let a UI mode/channel own an enterprise-wide domain concept.

### 3. Author the documentation set

Use existing templates and module conventions. The exact set depends on scale:

| Artifact | Purpose |
|---|---|
| Architecture / ADR | cross-domain decisions, ownership, invariants and trade-offs |
| SPEC.md | goals, non-goals, domain model, lifecycle, rules, data/API/UI/security/reporting, acceptance criteria |
| IMPLEMENTATION-PLAN.md | ordered phases, task IDs, dependencies, gates and PR boundaries |
| PROGRESS.md | verified current state, issue/PR links, tasks, decisions, evidence and Next action |
| TEST-PLAN.md | acceptance criterion → named tests, verification matrix and release tests |
| README.md | short entry point and reading order where a module needs it |
| Registry/index | discoverability and high-level status |

A multi-module initiative should have a shared architecture document and separately owned module specifications. Do not copy the full architecture into each SPEC; link to the authority and define local constraints.

### 4. Design a phase graph

For each phase:
- stable ID (P0, B1, F2, etc.);
- outcome and bounded scope;
- prerequisites and downstream consumers;
- tasks with explicit IDs;
- Definition of Done and acceptance evidence;
- migration, security, rollout and rollback gates;
- owner decisions and independent work that can proceed in parallel.

Model dependencies as a DAG. Verify no circular dependency. Separate discovery/decision phases from schema, service, UI and release work. Split cross-domain phases by bounded source module or contract boundary when several teams will work in parallel.

### 5. Build testable acceptance criteria

Every material SPEC acceptance criterion must map to at least one named test in TEST-PLAN.md. Include:
- unit/business rules and state transitions;
- route/API permissions, tenant isolation and input validation;
- DB constraints and migration fixtures;
- idempotency, retry, concurrency and reversal;
- accounting/stock/subledger reconciliation;
- UI/e2e, EN/AR, RTL and accessibility;
- provider/webhook/import recovery where relevant;
- operational and post-deploy smoke checks.

Never claim tests pass at planning time.

### 6. Create progress tracking before implementation

PROGRESS.md must say:
- verified existing implementation and exact source paths;
- not implemented / partial / in progress / merged;
- current phase and first next action;
- task and gate status with evidence;
- open decisions and blockers;
- merged PRs and test verification log.

A checkbox is [x] only after the corresponding behavior and evidence exist. An open PR is In Review, not Done. Avoid fictional task counts.

### 7. Decompose GitHub work

Use the issue-decomposition skill to create:
- one overall initiative tracker;
- concept/module tracker issues where multiple domains need independent status;
- one issue per bounded implementation task or phase slice.

Every issue must link its exact docs, parent tracker, dependencies, scope, acceptance checklist, tests and Definition of Done. Search existing issues and open PRs first. Do not create duplicates.

### 8. Review the plan before implementation

Run a consistency pass:
- every SPEC acceptance criterion has a plan task and test;
- every plan task belongs to an issue or is explicitly a local subtask;
- dependencies are real and acyclic;
- each issue is independently understandable and reviewable;
- trackers and PROGRESS use the same IDs/status vocabulary;
- architecture is not accidentally scoped to one channel when it is global;
- migration/security/accounting ownership is explicit;
- docs link to one another correctly.

Only then begin issue delivery through the issue-delivery workflow or module implementation through the new-module workflow.

## Planning output

Return a short plan summary with:
1. docs to create/update;
2. architecture decisions and owner questions;
3. dependency graph and gates;
4. tracker/issue breakdown and PR boundaries;
5. existing work reused;
6. what will remain unassigned until owner allocation;
7. validation and known limitations.

Do not promise background work. Finish the requested current-turn planning and create the artifacts requested.
