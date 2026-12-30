# Business Applications: open implementation items

The owner settled BA-D1 to BA-D11 on 2026-12-05 (see [the ADR](../../decisions/ADR-2026-12-05-business-applications.md) and [PROGRESS.md](./PROGRESS.md)). This file tracks the work those decisions created that is not yet done. Nothing here reopens an owner decision; each item states what is missing before it can close.

| ID | Item | Blocked by | Owner decision it comes from |
|---|---|---|---|
| BA-OPEN-1 | Viewer discovery of dynamic modes: verify the navigation-only all-mode policy against the real route and permission matrix before P4 | The P4 route/permission audit has not been run; no evidence yet that every mode entry is filtered by a resource permission | BA-D5 |
| BA-OPEN-2 | Permission migration safety: preserve historical role statements when editing unrelated permissions, reject newly assigned invalid or unassigned mode IDs, keep tenant-specific statements out of global system roles | Implemented, closure pending #625 slice 3 merge + re-verification: save path preserves historical statements and rejects new unassigned mode IDs (#1192, #1402, `role.service.spec.ts`); the mode-access backfill is organization-catalog-aware and global-role exactness is integration-proven (`role.system-roles-global.int.test.ts`, `role.mode-access.backfill.int.test.ts`). Stale registry-removed statements are deleted by the seed sync, pinned as intended | BA-D10 |
| BA-OPEN-3 | P0 repository audit acceptance (#618) | The audit document exists; acceptance is not recorded against a named reviewer and date | Precondition for implementation |
| BA-OPEN-4 | Existing-organization backfill execution | Owner approved the backfill design, not a production run. Needs the dry-run report, a rehearsed rollback and an explicit production go | BA-D1 |

## Reported after 2026-12-05

| ID | Decision as reported | Record |
|---|---|---|
| BA-D12 | An app type holds applications and an application holds the modes (the middle layer stays); a new organisation starts on General Business, the ERP application, when nothing is configured: the shipped default names it by its stable key, a saved default mode still wins, the assignment grants nothing, and assigning twice writes one row | Owner statement **reported** 2026-12-18, relayed 20:56 and 21:13 EET after his reported objection at 21:12 - not a primary record, provisional until a decision record exists; [ADR-2026-12-18](../../decisions/ADR-2026-12-18-default-application-for-new-organisations.md); #1772, #1785 |

## Resolved

### Assignment carries no entitlement check (#989 slice 3, resolved 2026-12-29)

`setOrganizationAssignment` deliberately has **no plan, entitlement or
subscription check**, and none is to be added at assignment time. An
organisation assignment is a catalog fact: it decides what appears, never
what is entitled. The plan is the only grant point for modules, so an
application may legitimately be assigned before the organisation's plan
catches up (pre-provisioning); enforcement stays downstream in the
entitlement resolver, module switches and per-API entitlement/permission
checks. Adding a check at assignment time would create a second grant
point and contradict the decisions below.

- BA-D4 (owner decision 2026-12-05): including a module in a Business
  Application grants no entitlement, subscription feature or permission;
  mode access is navigation-only and every API enforces permissions and
  entitlements itself. See
  [APP-TYPES-MODES-PLANS.md](../../architecture/APP-TYPES-MODES-PLANS.md).
- BA-D12 / ADR-2026-12-18 (reported 2026-12-18): "the assignment grants
  nothing" — it decides what appears, never what is entitled; the plan is
  the only grant point.
- Ruling: avuny, board #2243 comment 8200871463 (2026-12-29 23:45 EET),
  confirming the proposed default in the #989 scoped plan — deliberate
  catalog fact, no server check; #989 slice 3 records the decision and
  states it in the platform-web assignment section copy
  (`organizations.appType.assignmentNote`, en/ar) instead of adding
  enforcement. Slices 1–2 (assignments list; remove/set-primary) merged
  before this record; the customer mode switcher (#622) and the admin
  assignment screen (#1772) had already shipped, so no screen was rebuilt.

## Rules for closing an item

1. Record the evidence in the same comment or commit that closes it: the test name, the audit row, or the dry-run output.
2. Do not close an item by merging code that only adds the table, the enum or the type. The behaviour has to be exercised.
3. A production step (BA-OPEN-4) closes only on an owner go for that run, recorded with its date.
