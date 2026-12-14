# B1 contract, service and test plan: Operational Branch master (#658)

|          |                                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------ |
| Phase    | B1, contracts, master and MAIN initialization                                                          |
| Author   | Avuny-Bot-008                                                                                          |
| Baseline | `dev` at `8d3159c6`                                                                                    |
| Type     | Plan only. No schema, SQL, migration journal, snapshot, code or test file is created by this document. |
| Gate     | B0 (#657) accepted, and the owner migration gate open. Until both, nothing here is implemented.        |
| Evidence | [B0-PREFLIGHT.md](./B0-PREFLIGHT.md)                                                                   |

Names below are proposals. Each follows an existing convention cited by path. Anything the repository does not decide is listed in section 8 as an owner decision.

## 1. Scope

In: branch master, code uniqueness, status and safe deactivation, MAIN for every new organization, server service and routes (create, update, delete or deactivate, list, options, get), registry resource and audit events, English and Arabic locales, tests.

Out (stay with later phases): `warehouses.branch_id` and warehouse behavior (B2), member scope (B3), any document attribution (B4 to B7), Settings screens (B6), POS registers (B7). One-branch organizations keep working with no new configuration. Existing organizations are not changed by B1 (SPEC 9; a separate approved step creates their MAIN, see section 6).

## 2. Naming

| Item               | Proposal                                                                                                                     | Convention it follows                                                                                                                                                                                                              |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resource key       | `operational_branch`                                                                                                         | `hr_branch` already exists in `packages/contracts/src/modules/registry.ts:392` and in `org-structure/constants.ts` (`BRANCH_AUDIT_EVENTS = hr_branch.*`). Using plain `branch` would blur the two. The prefix keeps BR-01 visible. |
| Contract directory | `packages/contracts/src/operational-branch/` (`constants.ts`, `errors.ts`, `schemas.ts`, `index.ts`, `locales/{en,ar}.json`) | `warehouse/` layout                                                                                                                                                                                                                |
| Table              | `operational_branches`                                                                                                       | SPEC 8                                                                                                                                                                                                                             |
| Route base         | `/organizations/{orgId}/operational-branches`, plus `/organizations/{orgId}/operational-branch-options`                      | `warehouse/hono-routes` (`/organizations/{orgId}/warehouses`, `/warehouse-options`)                                                                                                                                                |
| Server module      | `apps/server/src/api/modules/operational-branch/`                                                                            | `warehouse/` layout: service, repository, permissions, error-map, mapper, `hono-routes/`                                                                                                                                           |
| Permission keys    | `create:`, `read:`, `update:`, `delete:`, `deactivate:` `operational_branch`                                                 | `warehouse/warehouse.permissions.ts`                                                                                                                                                                                               |
| Audit events       | `operational_branch.created`, `.updated`, `.deleted`, `.deactivated`, `.reactivated`, `.default_changed`                     | `warehouse` registry actions (`deactivated`, `reactivated`, `default_changed`)                                                                                                                                                     |

## 3. Contracts (pure)

- No database or runtime imports; `z` from `@avuny/zod`. Matches root `AGENTS.md`.
- Constants: code length bounds that back database check constraints (comment the constraint name as `org-structure/constants.ts` does), status values (`ACTIVE`, `INACTIVE`), suggested types from SPEC 3.1 (`store`, `distribution_center`, `office`, `showroom`, `workshop`, `other`), reserved code `MAIN`.
- DTOs: create, update, list query (status, search, paging), options item, summary, detail.
- Fields: stable internal code, English and Arabic name, type, status, address and contact fields as in SPEC 3.1, `isDefault`.
- Errors (each needs an HTTP mapping in the server error map): not found, duplicate code, reserved code, cannot deactivate default, cannot deactivate with active dependency, code locked after use, validation.
- Locales: English and Arabic key parity test, as `org-structure/locales.test.ts`.

## 4. Persistence (conceptual, not SQL)

- One row per branch, `org_id` from `orgRef()`, unique `(org_id, id)` as composite FK target (as `warehouses`, `ux_warehouse_org_id`).
- Unique `(org_id, lower(code))`.
- Exactly one default branch per organization: partial unique index on `(org_id)` where default, like `ux_warehouse_org_default`.
- Status as text with a check built from the contracts constants, as `hr_branches` does, not an enum.
- Soft deactivation only. No cascade delete from the organization beyond the existing org delete rule. Hard delete allowed only when never used (nothing references it in B1, so it is allowed until B2 adds the first dependency; B2 must update the blocker list).
- Timestamps from `timestamps()`.
- The migration is hand-written SQL plus a journal entry. Number is the next free one at merge time (`dev` is at `0098` at this baseline). Not authored here.

## 5. Service and routes

- Closure-factory service with the six mandatory methods, repository port, mapper, error map, as `warehouse`.
- Organization membership and RBAC enforced on every method. Audit row written in the same transaction as the change.
- Updates are conditional, concurrent edits do not create a second default or a duplicate code.
- Deactivation rules in B1: the default branch cannot be deactivated. Dependency blockers (warehouses, registers, open shifts, documents) are an interface with an empty implementation in B1, and B2 and B7 register their checks. B1 must not claim blocker coverage it does not have.
- Code is immutable after use in a posted document. B1 has no such document, so the rule is a documented stub with a test marker for B2.
- Options endpoint returns active branches only, ordered by default then name. It carries no scope filter in B1 (B3 adds it); this is called out in the route comment so B3 does not miss it.
- No branch id in a session or context payload. B6 fetches options.

### 5.1 Route list for B6 (amendment 2026-12-07, answers Bot-011 on #658)

B1 ships these routes, all organization-scoped and permission-checked. Names are planned, not built, and may change in review.

| Route                                    | Purpose                                                              | Permission key                        |
| ---------------------------------------- | -------------------------------------------------------------------- | ------------------------------------- |
| create, update, get, list, options       | CRUD and the active-only picker                                      | `create:`, `update:`, `read:`         |
| delete                                   | Hard delete, only while nothing references the branch                | `delete:`                             |
| deactivate, reactivate                   | Status change. Deactivate runs the registered blocker checks         | `deactivate:` (reactivate: `update:`) |
| set-default                              | Moves the default flag. Exactly one default per organization         | `update:`                             |
| deactivation blockers (read, one branch) | Runs the same registered checks as deactivate and returns the result | `read:`                               |

- The blocker read and the deactivate route share one server function, so the browser never computes blockers.
- In B1 the registry of checks holds only the default-branch rule. The response must say which check kinds are registered, so an empty list is not read as "no dependencies". B2 and B7 register warehouse, register, shift and document checks.
- There is no all-branches blocker route. B6 calls the one-branch read per row on demand.
- Hard delete and reactivation rules stay as in sections 4 and 5. Type values wait on OD-9, which is not answered in the 2026-12-07 owner decision log (#479 comment 7474162815).

## 6. MAIN initialization

- New organizations: add MAIN to `seedOrganizationDefaults` (`organization.service.ts:44-46`) in the same transaction as `seedInventoryDefaults`, same style: insert with `onConflictDoNothing` on `(org_id, lower(code))`, then set default only if the organization has no default. Retry produces exactly one MAIN.
- If a user already created a branch named `MAIN`, the seed must not claim it as system-owned (same guard as `seedInventoryDefaults` for warehouse codes).
- Existing organizations: B1 does not create MAIN for them. The backfill is a separate step in B2 under BR-08, after the read-only preflight (B0-PREFLIGHT.md section 7) and the owner's migration decision. Until then, code that needs a branch for an old organization must treat "no branch yet" as the legacy one-branch state.

## 7. Test plan (to write when the gate opens)

| Layer                                    | Cases                                                                                                                                                                                                                          |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Contracts unit                           | Schema accept and reject, length bounds match constants, reserved code, no forbidden imports, English and Arabic parity                                                                                                        |
| Service unit (fake repository)           | Create, duplicate code, reserved code, update, default change leaves exactly one default, deactivate default refused, deactivate non-default allowed, permission denied for each method, audit written                         |
| Repository and integration (CI database) | Unique code per organization, two organizations may reuse a code, composite FK isolation, one default per organization, concurrent create of the same code, concurrent default change, deactivation preserves the row          |
| Seed                                     | New organization has exactly one MAIN and it is default; running the seed twice leaves one; a user-created `MAIN` is not overwritten                                                                                           |
| Route                                    | 401 without session, 403 without permission for every route (route-access fixtures), owner reaches all routes, tenant isolation (another organization's branch id returns not found), error codes map to the right HTTP status |
| Registry                                 | New resource and actions appear with events; audit event strings match the registry                                                                                                                                            |
| Regression                               | One-branch organization works without extra setup; warehouse, inventory and costing suites unchanged                                                                                                                           |

Not applicable in B1: stock, cost and document tests (B2 onward).

## 8. Owner decisions for B1

None is assumed.

| ID   | Decision                                                                                                                                                                                        | Recommendation                                                  |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| OD-7 | Product entitlement key of the `operational_branch` resource. The registry ties each resource to a product (`warehouse` is `inventory`, `hr_branch` is `hr_core`). Branches serve all products. | `core`, so no organization needs Inventory to manage branches.  |
| OD-8 | Whether existing organizations get MAIN in B1 or in B2                                                                                                                                          | B2, after the preflight and the migration gate, as BR-08 reads. |
| OD-9 | Whether branch type is a closed list or free text                                                                                                                                               | Closed list from SPEC 3.1 with `other`, descriptive only.       |

## 9. Hand-off facts for other bots

- Bot-010 (B4) and Bot-011 (B6): nothing from B1 exists in code. Expected names are in section 2 and may change if OD-7 to OD-9 or B0 review change them. Branch master comes first, `warehouses.branch_id` comes from B2, scope from B3.
- Screens: B1 ships contracts, schema, services and routes only. Settings screens belong to B6 (IMPLEMENTATION-PLAN B6). Needs Bot-001 or owner confirmation.
- HR separation: B1 does not import or extend `hr_branches` and its contracts.
- Migration impact: one new migration with one table. It is held by the owner migration gate.
