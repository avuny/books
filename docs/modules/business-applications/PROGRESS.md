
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
- [x] P0-08 Complete owner decision review. Owner answered all eight questions on 2026-12-05; see the decision log below.

## Decision and deviation log

| ID | Decision / assumption | Status | Owner response |
|---|---|---|---|
| BA-D1 | Existing organizations backfilled to General Business: idempotent, reversible, dry-run report, rollback, never overwrite existing configuration | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D2 | Multiple Business Applications per organization with exactly one primary, enforced at database/service level | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D3 | SaaS platform admin configures modes in V1; catalog definitions code-owned, admin compositions persisted separately | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D4 | App inclusion grants no entitlement, subscription feature or permission | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D5 | `access:mode` is navigation-only; destinations filtered by permissions and entitlements, every API enforces its own authorization | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D6 | Published identities and versions are never hard-deleted and IDs never reused; retire/archive, remove capability in a new version | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D7 | General Business includes only modules whose routes and functionality are implemented and ready | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D8 | Gym/Dental and other industries deferred until their domain functionality exists | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D9 | Resource, product and application modules are distinct registries | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D10 | Global system roles stay global; no tenant-specific mode statements; unrelated permission edits preserve historical statements; invalid mode IDs rejected | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D11 | Reseeding the code catalog never overwrites admin configurations, assignments or published versions | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |

Open implementation items are tracked in [DECISIONS-OPEN.md](./DECISIONS-OPEN.md). IDs match [the ADR](../../decisions/ADR-2026-12-05-business-applications.md).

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
