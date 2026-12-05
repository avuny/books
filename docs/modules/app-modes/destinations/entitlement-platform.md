# P0 audit: entitlement, RBAC and platform findings (Bot-002)

Scope: P0-05 (legacy sidebar and API suite-gate gaps) and P0-06 (role statement cap, backfill and migration impact), plus the RBAC and seed facts P1 and P2 depend on. Evidence is from code on dev at `a45e8c6f`. Nothing here is inferred from labels. Destination rows live in the other `destinations/*.md` files.

## 1. Legacy sidebar behavior (P0-05)

Chain: `MODULES[resource].sidebar` -> `SIDEBAR_TREE` (`packages/contracts/src/sidebar/constants.ts`) -> seeded rows (`sidebar.seed.ts`) -> `sidebar.service.ts` `getForUser`.

| Fact                                                                                                                                                                                                                                                                                                                               | Evidence                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| An option is kept when the member holds at least one of `read`, `create`, `update`, `delete` on its resource. `list` is not in the visibility actions.                                                                                                                                                                             | `sidebar.permission-map.ts` `SIDEBAR_VISIBILITY_ACTIONS`                               |
| The module (suite) check applies only to options whose registry entry sets `requiresModuleEnabled`. That is CRM (lead, opportunity, crm_activity, campaign), HR (employee, hr_department, hr_position, hr_attendance, hr_shift, hr_holiday) and tax_code. Sales, purchasing, inventory and accounting options are permission-only. | `registry.ts` `requiresModuleEnabled: true` entries; `sidebar.service.ts` `getForUser` |
| So an organization without Sales or Purchasing (Free) still sees those entries if the role allows. The API now answers 403 `MODULE_NOT_ENABLED` for them (see section 2), so these are dead links on a plan without the suite. The service comment that says the routes "do not enforce the module gate" is stale.                 | `sidebar.service.ts` doc comment vs `module-gate.ts`                                   |
| `accounting` is hidden because it has no web page.                                                                                                                                                                                                                                                                                 | `OPTIONS_WITHOUT_WEB_PAGE`                                                             |
| The sidebar is web-only data. Mobile has no consumer.                                                                                                                                                                                                                                                                              | `apps/mobile` has no call to `/sidebar` (mobile owner to confirm in their file)        |
| The catalog is cached for 60 seconds, the per-user result is not cached. Overrides are presentation only and run after the permission gate.                                                                                                                                                                                        | `sidebar.service.ts`                                                                   |

Role visibility changes to expect when navigation moves to `access:mode` plus destination permission:

- Administrator and owner: no change (wildcard and implicit full access).
- Viewer: today it sees any option where it holds `read` (wildcard read). It also has `list` on every resource that has it (PR #579). With mode access derived from the registry it keeps every mode except POS. POS is new, so nothing is lost.
- Team manager: sees only Core entries today (organization, members, invitations, role read). It gets no operational mode. Unchanged by design.
- Custom roles: today an explicit `read:item` shows Items. Under mode access the role also needs `access:mode` for the mode that owns Items, or the entry disappears. This is the case the backfill (section 4) must cover. A custom role with only `list` on a resource shows nothing today and nothing later.
- System roles added later by other work are not in scope here.

## 2. API suite-entitlement enforcement (P0-05)

Mechanism: `MODULE_ROUTE_GROUPS` in `apps/server/src/api/module-gate.ts`, mounted per prefix in `routes.ts`. Any one effective module in the list lets the request through. The switch `API_MODULE_GATE` defaults to `on` and is not set in `wrangler.jsonc` (`docs/ops/release-readiness.md`). Tests run with it off.

Route groups mounted in `routes.ts` and how each is protected:

| Route group                                                                                                                                     | Suite check                                                                                          | Gap                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| accounting                                                                                                                                      | route gate: accounting                                                                               | none                                                                                                                                                                                                                        |
| assemblyCostType, assemblyOrder, billOfMaterials                                                                                                | route gate: inventory                                                                                | none for access. The separate `assembly` module gates nothing (see the owner note in PROGRESS)                                                                                                                              |
| attachment                                                                                                                                      | route gate: sales, purchasing or inventory                                                           | any of three, by design                                                                                                                                                                                                     |
| batch, inventoryTransfer                                                                                                                        | route gate: inventory_advanced                                                                       | none                                                                                                                                                                                                                        |
| inventoryCosting                                                                                                                                | route gate: inventory_costing                                                                        | the report router is mounted on the same prefix and covered by the same gate                                                                                                                                                |
| customerPayment, salesCreditNote, salesDelivery, salesInvoice, salesOrder, posSale                                                              | route gate: sales                                                                                    | none. POS has no suite of its own                                                                                                                                                                                           |
| purchaseOrder, purchaseReceipt, purchaseReturn, purchaseShipment, supplierCreditNote, vendorBill, vendorPayment                                 | route gate: purchasing                                                                               | none                                                                                                                                                                                                                        |
| paymentTerm                                                                                                                                     | route gate: purchasing or sales                                                                      | any of two: a sales order and an invoice carry a payment term too, and a sales-only organization must be able to read the terms its own documents reference (SPEC 2.4, sales soft dependency on purchasing)                 |
| party                                                                                                                                           | route gate: sales or purchasing                                                                      | none                                                                                                                                                                                                                        |
| paymentAccount                                                                                                                                  | route gate: accounting, sales or purchasing                                                          | none                                                                                                                                                                                                                        |
| item, itemCategory, unit, unitCollection, stockMovement, inventoryAdjustment, warehouse, warehouseLocation                                      | route gate: inventory                                                                                | none                                                                                                                                                                                                                        |
| tax                                                                                                                                             | route gate: tax                                                                                      | none                                                                                                                                                                                                                        |
| dataExchange                                                                                                                                    | route gate: inventory, sales, purchasing or accounting                                               | one gate for four import/export areas, so an entity of a suite the org lacks may still pass through another suite. Bot-004 to confirm per entity                                                                            |
| campaign                                                                                                                                        | route gate: crm                                                                                      | none                                                                                                                                                                                                                        |
| employee                                                                                                                                        | route gate: hr_core                                                                                  | none                                                                                                                                                                                                                        |
| lead, opportunity, activity                                                                                                                     | no route gate. Each has its own service-level module gate in `deps.ts` (CRM) with its own error code | different error code than `MODULE_NOT_ENABLED`; the navigation resolver must not assume one code                                                                                                                            |
| attendance                                                                                                                                      | no route gate. Service-level check on `hr_attendance` (`attendance.service.ts`)                      | same as above                                                                                                                                                                                                               |
| orgStructure                                                                                                                                    | no route gate. Service-level gate through `deps.ts` module gate (`hr_core`)                          | same as above                                                                                                                                                                                                               |
| **unitConversion**                                                                                                                              | **none**: not in `MODULE_ROUTE_GROUPS`, no service gate found                                        | **Gap.** Registry product is `inventory`. Inventory is on every plan today, so no exposure now, but the group is outside the gate. Fix: add `unitConversion: ["inventory"]` (one line, owner: whoever owns the unit module) |
| dashboard                                                                                                                                       | no route gate. The dashboard reads module state itself (`dashboard.*.ts`)                            | reads, no suite data leak found in this audit. Not a destination in modes                                                                                                                                                   |
| sync                                                                                                                                            | none, intentionally ungated (fleet rule)                                                             | none                                                                                                                                                                                                                        |
| organizations, organizationFeature, organization-users, organization-invitations, roles, sidebar, users, auth, otp, geo, billing, admin, health | none, core or platform                                                                               | none, always on                                                                                                                                                                                                             |

Entitlement beyond the suite (features): the route gate checks suites only. Feature keys (`feature.multi_warehouse`, `feature.custom_roles`, attachments, and so on) are enforced in the services that use them (for example the multi-warehouse gate mounted in `routes.ts`, custom roles in `role/deps.ts`). The navigation resolver (P3) must treat a destination's required feature keys as a navigation filter only. The API enforcement stays where it is.

Statement for P3: a returned destination is safe only if its API group is in the table with a suite check. Destinations of groups with a service-level check (CRM, attendance, org structure) are safe too, with the other error code.

## 3. RBAC and role seed facts that shape P1 and P2

1. `PERMISSION_CATALOG` is derived from `MODULE_LIST`. `findInvalidStatement` rejects any resource that is not in the catalog (`unknown_resource`) and any non-wildcard `resourceId` on a resource that is not `scopable`.
2. **Seed hazard.** `syncSystemRoles` (`role.seed.ts`) deletes, in every role including custom roles, each statement whose (resource, action) pair fails `findInvalidStatement`. A virtual `mode` resource that is not known to `findInvalidStatement` would have all its grants deleted on every deploy seed, and `SYSTEM_ROLES` entries for it would throw. P2 must add the virtual resource to the validation path (a separate list that `findInvalidStatement` and the catalog types both read), with `access` as its only action and `resourceId` required to be `*` or a registered mode ID.
3. `PermissionResource` and `PermissionAction` types are derived from `ModuleKey`. The virtual resource needs its own type union so `PermissionStatement` accepts it without putting `mode` into `MODULES`.
4. `evaluate` treats a statement with a specific `resourceId` as applying only to a check for that same id. A collection-level check (no id) is satisfied only by `*`. `hasPermission(snapshot, "access:mode", modeId)` therefore needs the mode ID passed on every check. A grant on `access:mode` with `*` covers all modes.
5. `grantsAll` compares wildcards literally, so a scoped mode grant needs the actor to hold that mode or `*`. This already gives the escalation protection US-MODE-04 asks for. P2 adds tests.
6. Viewer is `allow(*, read)` plus a `list` allow for every resource that has `list` (derived). `allow(*, read)` does not cover `access`. Viewer mode access must be explicit statements derived from the registry `viewerDefaultAccess`, excluding POS.
7. The Administrator `allow(*, *)` already covers `access:mode` for every mode.
8. `ROLE_MAX_STATEMENTS = 200` (contracts `role/constants.ts`), enforced by the Zod `StatementListSchema` on the way in. The seed and a direct DB write bypass it, so the backfill must check it itself. `MEMBER_MAX_ROLES = 20`.
9. Permission cache: `role.permissions.ts` has `invalidateMember` and `invalidateRole`. A backfill that writes rows must invalidate each changed role, or use the TTL.

## 4. Custom-role backfill: preflight and rules (P0-06)

Goal: a custom role that can open a destination today keeps seeing it, without gaining any business permission.

Read-only preflight (no writes, runs in dry-run by default):

1. Load every custom role (`roles.org_id IS NOT NULL`) with its statements.
2. For each role, compute the modes whose destinations the role can open today: a destination is open when the role evaluates true for any of `read`, `create`, `update`, `delete` on the destination's resource (the legacy visibility rule), using the pure `evaluate`. Honor denies.
3. Skip a mode when the role already allows `access:mode` for it, or denies it (a deny stays; never override).
4. Never add POS by inference from Sales. POS is new; roles get it only by explicit grant.
5. Report per role: current statement count, modes to add, statement count after, whether the result would exceed 200. Also report roles that would exceed it, roles with a wildcard resource (they need one `access:mode` `*` statement, not one per mode), and roles assigned to no one.
6. Totals: roles scanned, roles to change, statements to add, roles over the cap.

Backfill rules:

- Idempotent. Insert only `allow access:mode <id>` rows that are missing. Rely on the unique index `ux_role_permission`.
- A role whose wildcard `*`/`*` allow already covers `access` is skipped (no rows needed).
- If the result would exceed 200, write nothing for that role and list it for a human decision (collapse into one `*` statement is a decision for the owner, not for the script).
- Business statements are never read-modified. Test: the set of non-mode statements before equals the set after.
- Invalidate the permission cache per changed role.
- Dry run first and print the report. A real run needs the owner's explicit go for production. Tests run on a seeded test database.

Open question for the owner, only if the preflight finds roles over the cap or roles whose destinations span a mode they are not meant to see: how to handle them. The default is to leave them untouched and list them.

## 5. Migration impact (P0-06)

- `role_permissions.resource` and `.action` are `text`. Migration `0004` made them PG enums and migration `0010_last_komodo.sql` converted them back to text and dropped the enum types. The old pattern CHECK constraints were dropped in `0004`. No check constraint on these columns remains in the Drizzle schema (`packages/db/src/schema/access-control/role.ts`).
- `resource_id` is text, default `*`. A mode ID fits.
- Verified with `drizzle-kit generate` on dev `a45e8c6f` (output discarded, repo restored). It proposes only `DISABLE ROW LEVEL SECURITY` statements for HR and tax tables, which is unrelated drift (RLS is applied from `packages/db/drizzle/rls`), and no change to `role_permissions`. Adding `access:mode` rows changes data only.
- Conclusion: no migration is needed for P1 and P2. If a later PR finds it needs one, take the next free number at merge time.

## 6. Risks and compatibility list

1. Seed hazard in section 3 item 2. Highest risk. P2 must land the validation change in the same PR as the first `SYSTEM_ROLES` mode statement.
2. Dead sidebar links on plans without Sales, Purchasing or Inventory-advanced. The navigation resolver (P3) fixes this by requiring the suite for every business destination. Until the legacy sidebar is retired, an adapter should apply the same suite check.
3. `unitConversion` is outside the module gate (section 2).
4. `dataExchange` passes on any one of four suites.
5. CRM, HR attendance and org structure answer with their own error codes, not `MODULE_NOT_ENABLED`.
6. The tests run with `API_MODULE_GATE=off`, so suite enforcement is covered only by `module-gate` tests and a few integration cases. P3 integration tests must turn the gate on.
7. Plan content changes (CRM and HR on Pro and Max, PR #616) mean modes for CRM and People must resolve per organization, never from a fixed plan list. The registry must not hard-code plan names.
8. POS has no suite. Its gate is `sales` and the Sales permissions. The registry needs to say so explicitly and the POS mode must default to no Viewer access.

## 7. Suite gate coverage (issue #689, closes part of F-D1)

Fixed in `apps/server/src/api/module-gate.ts`:

- Four mounted route groups had no gate at all: `attendance` (now `hr_attendance`), `leave` (now `hr_leave`), `orgStructure` (now `hr_core`) and `unitConversion` (now `inventory`). The unit test "gates every mounted route group unless it is listed as ungated" was failing on dev because of them.
- Every route group that lists more than one suite is now listed in `SHARED_ROUTE_GROUPS` with a written reason, and a test fails if a new multi-suite group appears without one. The list is the audit of where the gate cannot decide and a service must.
- `isModuleEnabled(orgId, moduleKey, port)` and `moduleNotEnabled(c)` are exported so a service can enforce the suite of the entity it acts on with the same entitlement port and the same 403 body.

Where the group cannot decide because the entity is not in the request path, and where each one landed:

| Group                          | Owner   | Outcome                                                                                                                                                                                                                                 |
| ------------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dataExchange`                 | Bot-004 | Done in #743: `data-exchange/suite-gate.ts` resolves the suite of the entity a job acts on, and import validation, import execution and export jobs refuse with `MODULE_NOT_ENABLED`, so a sales-only organization cannot import items. |
| `party`                        | Bot-002 | Done in #740: `party.suites.ts` maps `CUSTOMER` to `sales` and `VENDOR` to `purchasing`, and the service refuses with `MODULE_NOT_ENABLED` (see below).                                                                                 |
| `attachment`, `paymentAccount` | shared  | Decided: genuinely shared surfaces, keep any-of. An attachment belongs to whatever entity it hangs off, and sales and purchasing both need payment accounts to raise a payment, so neither group can name one owning suite.             |

No migration, no new permission key, and `MODULE_NOT_ENABLED` is unchanged.

### The party half (done)

`apps/server/src/api/modules/party/party.suites.ts` holds `PARTY_ROLE_SUITE`: customers belong to `sales`, vendors to `purchasing`. `create`, `update`, `get`, `list`, `listOptions` and `addRole` call it after the resource permission check and before any read or write, and answer `MODULE_NOT_ENABLED` (403), the same code and body the route-group gate returns.

Two deliberate exceptions:

- **Deactivation is never blocked.** Turning a role off only removes access, and a plan change must not strand a party the organization still has to clean up.
- **`assertActiveRole` is not gated.** The document module calling it already sits behind its own suite gate, and adding a second check there would give a partial-plan organization two different codes for the same refusal.

The check reads through `isModuleEnabled` in `module-gate.ts`, so it uses the same entitlement port as the gate and fails open on a failed entitlement read. `config.API_MODULE_GATE=off` (tests, local, Playwright) skips it, so the existing party suites keep their behaviour.

### What the group gate already covers

`MODULE_ROUTE_GROUPS` is applied in `apps/server/src/api/routes.ts` (lines 134-140) and `config.API_MODULE_GATE` defaults to `"on"`. It is `"off"` only in `apps/server/src/api/test-support/env.ts` and `apps/web/playwright.config.ts`, so a scan of module folders, or any local test run, does not show it. Read the coverage from the route table, not from whether a service calls the entitlement port.

| Surface                                                                                                                                                                                                      | Suite enforcement today                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| inventory: item, itemCategory, unit, unitCollection, warehouse, warehouseLocation, stockMovement, inventoryAdjustment, inventoryTransfer, inventoryCosting, billOfMaterials, assemblyOrder, assemblyCostType | group gate                                                           |
| sales: salesOrder, salesInvoice, salesDelivery, salesCreditNote, customerPayment, posSale                                                                                                                    | group gate                                                           |
| purchasing: purchaseOrder, purchaseReceipt, purchaseReturn, purchaseShipment, vendorBill, vendorPayment, supplierCreditNote                                                                                  | group gate                                                           |
| accounting, tax                                                                                                                                                                                              | group gate                                                           |
| attendance, leave, orgStructure, unitConversion                                                                                                                                                              | group gate since #689, plus a service check                          |
| CRM (lead, opportunity, campaign, activity) and sync                                                                                                                                                         | service check only, by design                                        |
| dataExchange, party                                                                                                                                                                                          | group gate, then the entity's own suite in the service (table above) |
| attachment, paymentAccount, paymentTerm                                                                                                                                                                      | group gate, any-of by decision (table above)                         |
| organization, role, users, invitations, sidebar, navigation                                                                                                                                                  | always on, no suite                                                  |
