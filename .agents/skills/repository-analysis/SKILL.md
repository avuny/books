---
name: repository-analysis
description: Evidence-first analysis of an existing repository before proposing architecture, writing specifications, planning work or creating issues.
---

# Repository Analysis Skill

Use this skill before planning a new module, cross-cutting initiative, major refactor, integration or architecture change in an existing repository. The purpose is to discover what already exists, what is in progress, what is merely documented, and what is actually safe to build next.

## Non-negotiable rules

- Inspect before designing. Do not infer implementation from a README, issue title, feature registry status or an old specification.
- Distinguish **implemented**, **partially implemented**, **documented/planned**, **in progress in an open PR**, **blocked**, **deprecated** and **unknown**.
- Cite concrete repository evidence: file paths, symbols, schema definitions, routes, tests, migrations, merged PRs or issue numbers.
- Search for existing capabilities before creating new tables, services, endpoints, jobs, UI or issues.
- Never assume an open PR is merged, a closed issue means deployed, or an existing type means it is enforced.
- Do not change code/schema/migrations during an analysis-only task. If the owner asked for implementation as well, finish the analysis and record its gate before editing.
- Read root AGENTS.md and every applicable nested AGENTS.md before planning work in that package. Follow the root task-to-skill map.
- Owner decisions (money, accounting policy, legal/statutory rules, security, migrations with data loss, production and releases) must be recorded as open until the owner answers.

## Required discovery sequence

### 1. Establish repository and working-state facts

When a local clone is available, inspect:

```sh
pwd
git rev-parse --show-toplevel
git status --short --branch
git branch --show-current
git log -10 --oneline --decorate
git remote -v
```

Do not discard, reset or overwrite local changes. If there is no local clone, say so and use connected repository evidence only.

Confirm:
- repository and target/base branch;
- current branch and whether it is clean;
- active package manager, monorepo/workspace structure and runtimes;
- actual build/test/codegen/deploy workflows;
- default development branch and release branch;
- repository conventions for branch names, commits, PRs, migrations and review.

### 2. Discover instructions, skills and workflows

Search for:
- root and nested AGENTS.md / CLAUDE.md / other agent instructions;
- .agents/rules/, .agents/skills/, .agents/workflows/;
- .github/ISSUE_TEMPLATE/, PR templates, CI workflows and CODEOWNERS;
- docs indexes, architecture guides, templates, testing standards and contribution docs.

Read the instructions relevant to the intended package and task. Record missing instructions and contradictory rules; do not create another rule if an existing one already covers the requirement.

### 3. Build the documentation map

Inspect:
- docs index and feature/module registry;
- relevant README, SPEC, architecture docs and ADRs;
- IMPLEMENTATION-PLAN, PROGRESS and TEST-PLAN;
- decisions, audits, TODOs and package TODO files;
- shared contracts and source-of-truth module boundaries.

For each relevant module, record its documented status and compare it with implementation evidence.

### 4. Inspect the implementation, not just its public surface

Trace the actual user journey and data ownership across layers:
- UI routes/features and generated clients;
- API route registration, request schemas, permission and entitlement guards;
- services, repositories, ports, adapters, side effects and audit events;
- DB schemas, constraints, indexes, relations, migrations and seeds;
- background jobs, webhooks, external integrations and provider state;
- tests and test fixtures.

Search by domain concepts, not only the proposed module name. Verify whether functionality exists under another module or a different name.

For financial/inventory domains, explicitly trace source documents, allocations, journals, stock movements, costing, reversals, idempotency and reconciliation. For multi-tenant systems, trace tenant isolation and server-side authorization paths.

### 5. Verify history and active work

Inspect current:
- open and recently merged issues;
- open/draft/recent PRs and their actual changed files;
- feature branches and commit history when relevant;
- blockers, linked dependencies, assignment and bot ownership;
- CI status and migration journal state when changes may affect them.

Search before creating any issue or branch. Link and reuse an existing issue when it owns the work. Do not create a duplicate to make tracking look cleaner.

### 6. Record evidence and uncertainty

Copy and complete [docs/templates/REPOSITORY-AUDIT.md](../../../docs/templates/REPOSITORY-AUDIT.md) for a durable initiative audit, then create a concise evidence matrix:

| Area | Current behavior | Evidence | Status | Gap / risk |
|---|---|---|---|---|
| Domain owner | ... | path/symbol/issue/PR | implemented / partial / planned / unknown | ... |
| Contracts/API | ... | ... | ... | ... |
| Data/schema/migration | ... | ... | ... | ... |
| UI/platform | ... | ... | ... | ... |
| Tests/security | ... | ... | ... | ... |
| External integration | ... | ... | ... | ... |

Use exact issue/PR numbers and paths. Distinguish observations from recommendations. Do not invent line numbers, test results, approvals or implementation state.

## Required output before planning

Provide:
1. **Executive summary** — what exists and what the requested work actually means.
2. **Current-state map** — domain ownership and end-to-end flows.
3. **Reusable existing work** — components/services/contracts/issues/PRs to extend, not duplicate.
4. **Gaps** — split into code, schema, API, UI, testing, documentation, security, operations and product decisions.
5. **Risks and dependencies** — especially data migration, source-of-truth, tenant isolation, accounting/stock side effects and active work conflicts.
6. **Open decisions** — who must decide, recommendation, what is blocked and what can proceed.
7. **Evidence-linked next steps** — ordered work with phase gates.

## Stop / escalation gates

Do not proceed into implementation when:
- source-of-truth ownership is ambiguous for posted business data;
- a migration may rewrite/delete existing tenant data without a proven preflight/rollback;
- two active contributors own the same contracts/schema/migration;
- implementation depends on an unapproved owner/accountant/legal/provider decision;
- current code contradicts a spec in a way that changes business semantics.

Record the blocker and recommended answer in the owning issue and the repository's coordination process. Continue with independent work where safe.

## Completion check

Analysis is complete only when a fresh contributor can identify:
- what is already built;
- what is only planned;
- which issues/PRs own remaining work;
- what must not be duplicated;
- the first safe, unblocked task;
- the evidence supporting those conclusions.
