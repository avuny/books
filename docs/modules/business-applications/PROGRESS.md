
# PROGRESS — Business Applications and Edition-Driven Workspaces

| | |
|---|---|
| Spec | SPEC.md v1.0 · 2026-12-05 |
| Plan | IMPLEMENTATION-PLAN.md |
| Tests | TEST-PLAN.md |
| Last updated | 2026-12-05 |
| Current phase | Documentation review / P0 |
| Implementation done | 0 / 9 phases |
| Gates passed | 0 / 10 |

## Status and resume protocol

This is a **Proposed docs-only baseline**. No application code, schema, seed, organization assignment, role migration or platform UI has been implemented by this initiative.

Resume:
1. Read root AGENTS.md, docs/WORK-TRACKING.md, .agents/rules/70-bot-coordination.md and relevant package/app AGENTS.md.
2. Read SPEC sections 0–3, current implementation phase and this file.
3. Inspect latest dev, assigned issue, linked PRs and merged code.
4. Continue at Next action. Do not infer completion from an open PR.
5. Tick tasks only after acceptance criteria and test evidence exist. Update PROGRESS and TEST-PLAN in the implementation PR.

Legend: [ ] todo · [~] in progress · [x] done · [blocked] blocked · [-] not applicable with reason.

## Next action

> **P0-01 (#618)** — Audit current App Modes, resource/product registries, dashboard/widget catalog, role implementation, platform admin patterns, organization provisioning and multi-industry proposal. The docs PR must merge before implementation starts.

## Delivery issue map

| Phase | Issue | Outcome | Status |
|---|---:|---|---|
| P0 | #618 | Current catalog/mode/RBAC/assignment audit | [ ] |
| P1 | #732 | Code-owned module/widget catalog and seed snapshots | [ ] |
| P2 | #733 | Platform Business Application editor and versions | [ ] |
| P3 | #734 | Organization assignments and version pins | [ ] |
| P4 | #735 | Dynamic App Mode RBAC and role editor | [ ] |
| P5 | #736 | Authoritative navigation and per-mode dashboard API | [ ] |
| P6 | #622 | Edition-driven web shell/dashboard | [ ] |
| P7 | #623 | Edition-driven mobile and offline continuity | [ ] |
| P8 | #624 | POS specialized mode, independently gated | [ ] |
| P9 | #625 | Regression, migration cleanup and release | [ ] |

## Status board

| Phase | Tasks | Gate | Status |
|---|---:|---|---|
| P0 Audit | 8 | Existing code/data and migration verified | [ ] |
| P1 Catalog | 7 | Code-owned snapshot reproducible and seed-safe | [ ] |
| P2 Platform admin | 8 | Valid draft publishes immutably | [ ] |
| P3 Org assignment | 7 | Multiple pinned apps and primary fallback work | [ ] |
| P4 RBAC | 8 | Dynamic grants org-scoped and non-escalating | [ ] |
| P5 API | 9 | Secure union and widget layout work | [ ] |
| P6 Web | 5 | Shell consumes API; canonical routes preserved | [ ] |
| P7 Mobile | 5 | Real screens, RTL and offline continuity pass | [ ] |
| P8 POS | 5 | Transaction and register/branch gates pass | [ ] |
| P9 Release | 5 | V1 acceptance criteria evidenced | [ ] |

## Historical foundation to reuse

- [x] Static mode/destination contracts and validation merged in PR #639. Reuse destination evidence; fixed APP_MODES is not the final runtime mode source.
- [x] Virtual access:mode permission and system-role groundwork merged in PR #645.
- [x] Role service scoped/wildcard/escalation tests merged in PR #646.
- [x] Pure Mode Access role-editor helpers merged in PR #648.
- [ ] Role editor/server validation must become organization-aware in #735.
- [ ] Navigation must load effective assigned apps/modes in #736.

## P0 — Repository audit

- [ ] P0-01 Read root/package/app guidance and related SaaS, Multi-Industry, App Modes and Dashboard specs.
- [ ] P0-02 Audit merged static App Modes/RBAC PRs; identify reusable code vs fixed-mode assumptions.
- [ ] P0-03 Audit MODULES, PRODUCT_MODULES, APP_MODES, SIDEBAR_TREE, widget catalog, routes and service enforcement.
- [ ] P0-04 Audit platform admin registry, permissions, audit and DB patterns.
- [ ] P0-05 Audit org provisioning, existing org population and industry presets.
- [ ] P0-06 Audit role storage, global system roles, custom roles, cache and statement cap.
- [ ] P0-07 Produce data model, API boundaries, seed, migration/backfill and rollback evidence.
- [ ] P0-08 Complete owner decision review.

## Decision and deviation log

| ID | Decision / assumption | Status | Owner response |
|---|---|---|---|
| BA-D1 | Business Application is a platform-defined composition with immutable published versions | Proposed | Pending docs review |
| BA-D2 | SaaS platform admin configures applications/modes in V1; tenant customization is future | Proposed | Owner direction 2026-12-05 |
| BA-D3 | Resource, product and application modules are distinct | Proposed | Preserves existing registries |
| BA-D4 | Module/widget catalog definitions are code/seed-owned snapshots; compositions are separate admin data | Proposed | Owner direction 2026-12-05 |
| BA-D5 | An org may have multiple Business Applications, with one primary | Proposed | Aligns Multi-Industry direction |
| BA-D6 | App inclusion does not grant subscription entitlement or business permission | Proposed | Existing SaaS/RBAC invariants |
| BA-D7 | Global system roles remain global; no org-specific mode IDs on shared role rows | Proposed | Required by existing schema |
| BA-D8 | Viewer all-mode discovery may be navigation-only; resource read permissions still filter entries | Open | Verify before P4 |
| BA-D9 | Existing orgs start with General Business via reviewed reversible backfill | Open | Review before P3 |
| BA-D10 | Initial General Business composition is based on current route readiness | Open | Confirm at P0 |

## Deviations

None. Implementation deviations require a dated entry before or in the same change as code.

## Verification log

| Date | Scope | Evidence | Result |
|---|---|---|---|
| 2026-12-05 | Repository architecture | Inspected MODULES, PRODUCT_MODULES, APP_MODES, RBAC helpers, dashboard service, SaaS catalog sync, platform registry/admin and multi-industry spec | Findings included in proposed SPEC; no code/tests/migrations run |
| 2026-12-05 | Issue tracking | Re-scoped #618, #622–#626; created #732–#736; closed static #619 completed and #620/#621 superseded | See tracker #626 |

## Blockers

- Docs proposal must be reviewed and merged before implementation starts.
- Viewer default mode discovery and initial General Business composition remain review items.
- Gym/Dental modules are unavailable until their domain implementations and tests exist.
