# Assembly costing policy: organization settings design

Design for the organization-level Assembly / Manufacturing Costing settings. Documentation only:
this file specifies the settings contract, the storage shape and the enforcement rules. It creates
no table and no migration, and it does not implement the period-end journal.

Issue: #791 (assembly period-end absorption close). Shared settings architecture: #914.

Owner direction (2026-12-07, on #791): Assembly costing and period-end behaviour must be
organization configuration, not hard-coded globally. Each manufacturer may have a different
approved costing policy and chart of accounts. The same direction states plainly that it is not
approval of the under- and over-absorption journal treatment, which is still with the accountant.

Architecture direction (2026-12-07, on #914): module-owned typed settings, organization scope by
default, a typed discovery/metadata contract in the shared contracts layer, one table per domain,
semantic account mappings, append-only history, and posted transactions keep the policy snapshot
they were posted under. No catch-all untyped settings store and no JSONB label bag.

## 1. What exists on dev today

Checked on `dev` at `119ed0b5`, 2026-12-07.

| Piece | Where | Reuse |
|---|---|---|
| Absorbed account mapping | `account_mappings`, key `ASSEMBLY_COST_ABSORBED`; chart entry code `5600`, type `EXPENSE`, normal balance `CREDIT`, parent `OPERATING_EXPENSES`, `allowPosting: true`, `skipWhenCodeTaken: true` | The settings never carry an account code. They resolve through this mapping key. |
| Cost of sales mapping | `account_mappings`, key `COST_OF_GOODS_SOLD`; chart entry code `5100`, type `EXPENSE`, parent `COST_OF_SALES` | Same. Used by the close entry only, and the close entry is blocked (section 7). |
| Actual-cost accounts per cost type | `assembly_cost_types.expense_account_id`, with an org/account index and FK | Already the mechanism that names where actual cost sits. Not duplicated in settings. |
| Absorption report | `assembly-order/reports/reports.service.ts` and `reports.repository.ts` (absorbed, actual, difference, variance, `accountCheck`) | The report is the reader of these settings, not a second source of policy. |
| Platform-wide named settings | `packages/db/src/schema/platform/settings.ts` (`platform_settings`, key + jsonb) | **Not a template.** It is platform scope, edited in the admin app, and its key/value shape is exactly what #914 rules out for organization domain settings. |

Migrations live in `packages/db/drizzle`; the latest applied file on this branch's base is `0104`.
Nothing in this document adds a file there.

## 2. Settings contract

Resource: `assembly_costing_settings`, one row per organization. The module owns the schema,
defaults, validation and behaviour; the shared platform layer provides discovery, the settings
shell and the audit conventions.

| Key | Type | Default | Allowed values | Consumer |
|---|---|---|---|---|
| `overheadBasis` | enum | `NONE` | `NONE`, `PRODUCTION_UNITS`, `MACHINE_HOURS` (reserved), `LABOUR_HOURS` (reserved) | Report display, and the overhead application slice when it is approved |
| `overheadRateMinor` | bigint, minor units, nullable | `null` | `>= 0`, required when `overheadBasis` is not `NONE` | Same |
| `overheadRateEffectiveFrom` | date, nullable | `null` | Not before the current open period's start when set on an existing policy | Same |
| `periodEndCloseEnabled` | boolean | `false` | `true` / `false` | Close-entry availability (section 7) |
| `periodEndRequiresApproval` | boolean | `true` | `true` / `false`; `false` is rejected while the journal treatment is unconfirmed | Close-entry workflow (section 7) |
| `varianceTreatment` | enum, nullable | `null` | `null` while unconfirmed; later `OVER_TO_COGS_UNDER_PERIOD_EXPENSE` or `OVER_AND_UNDER_TO_COGS` | Close entry only |

Resolved, not stored, and read through the existing mechanisms:

- absorbed account: `ASSEMBLY_COST_ABSORBED` mapping;
- variance account: `COST_OF_GOODS_SOLD` mapping;
- actual-cost accounts: `assembly_cost_types.expense_account_id` per cost type;
- output and component accounts: `INVENTORY_ASSET` (per category inventory accounts arrive with
  inventory-costing W6 and change nothing here).

**What each basis reads from, and which ones work today.** `PRODUCTION_UNITS` reads the produced
quantity of posted orders in the period, `assembly_order_outputs.base_qty`, and it is the only basis
that can be applied today. `NONE` means overhead is entered by hand as cost lines and no rate
applies.

`MACHINE_HOURS` and `LABOUR_HOURS` stay in the enum as **reserved** values. The owner direction names
them, so the option exists and is visible; what does not exist is the measure behind them. No time is
captured anywhere on dev today: `assembly_order_cost_lines` carries `quantity`, `rate_minor` and
`amount_minor`, but that quantity is informational, nullable and entered per order, so a period total
of hours derived from it would be a guess.

A write naming a reserved basis is refused with `ASSEMBLY_OVERHEAD_BASIS_UNSUPPORTED` and a message
that says the measure is not captured yet. That refusal is the honest form of the gap: the setting is
offered, the reason it cannot be used yet is stated, and nobody can store it and then wonder why the
report has nothing to apply. Each reserved value turns on when a slice gives it a source (a
per-operation time entry that sums to hours per cost type, or machine run time), and that slice names
the field it reads and the basis it enables.

`varianceTreatment` is deliberately nullable with no default. A settings row cannot supply the
accountant's answer, and an absent value must read as "unconfirmed", never as a silent default.

## 3. Storage shape

One table per domain, as #914 directs:

```
assembly_costing_settings
  org_id                      uuid primary key references organizations(id)
  overhead_basis              enum not null default 'NONE'
  overhead_rate_minor         bigint null check (overhead_rate_minor is null or overhead_rate_minor >= 0)
  overhead_rate_effective_from date null
  period_end_close_enabled    boolean not null default false
  period_end_requires_approval boolean not null default true
  variance_treatment          enum null
  created_at, updated_at, updated_by

assembly_costing_settings_history   (append-only)
  id, org_id, changed_at, changed_by, reason,
  before, after   (typed columns, one per setting key)
```

The domain is narrow and fixed, so typed columns, not a payload blob. Whether the history table is
module-owned with typed before and after columns, or the shared audit writer with a typed payload, is
open question 2 in section 9; this document does not settle it twice. If a later slice makes it
genuinely wide, the change is a reviewed schema change with its own migration, not a JSONB escape
hatch. `platform_settings` is not reused here: it is platform scope, and #914 forbids the
catch-all shape for organization domain settings.

## 4. Validation and enforcement

All of this is server side. A hidden field or a disabled control is not enforcement.

1. Writes require the module's own permission (section 6). A user without it cannot write, whatever
   the client sends.
2. Account references are resolved through mapping keys, and the resolved account must belong to the
   organization's chart of accounts and be of an allowed type for its role (`EXPENSE` for both
   absorption and variance roles today). A missing or type-incompatible mapping is a setup error
   (`ASSEMBLY_MAPPING_MISSING` for posting, a validation error for settings writes), never a
   fallback account.
3. `overheadRateMinor` is required and non-negative when `overheadBasis` is not `NONE`, and must be
   `null` when it is `NONE`.
4. A settings write never opens a closed accounting period, never posts, and never rewrites a posted
   or closed record. Changing a policy affects future postings only.
5. `periodEndRequiresApproval: false` is rejected until the accountant's treatment is recorded. With
   the treatment unconfirmed, a close entry always needs explicit user review.
6. Effective dates do not reach back into a closed period. A retroactive change is refused with a
   clear error rather than silently applied.
7. Enum values are validated against the shared contract, so an unknown value is a 400 at the edge,
   not a stored string.
8. **Module off means no settings.** Reads and writes are refused with `MODULE_NOT_ENABLED` (403, the
   same body as the route gate) when `inventory.assembly-orders` is not effective for the
   organization, checked with `isModuleEnabled` from `apps/server/src/api/module-gate.ts`. The
   resolver returns no policy in that state, and no caller may read an absent policy as a default
   rate. A settings row cannot be edited for a module the organization does not have.
9. **A reserved basis is refused, not silently absent.** `MACHINE_HOURS` and `LABOUR_HOURS` are in
   the contract and refused at write time with `ASSEMBLY_OVERHEAD_BASIS_UNSUPPORTED` until their
   measure is captured (section 2). `PRODUCTION_UNITS` is the only basis a write may set today, so the
   report can never show a configured basis with nothing to apply it to, and the two bases the owner
   named stay visible instead of looking unrequested.

## 5. Scope and precedence

- Organization scope only in v1. No branch or store override: costing policy is a per-organization
  accounting choice, and a branch split would make period-end reporting and the absorption account
  balance ambiguous. A branch override needs its own decision and its own resolver, and is not
  designed here.
- A branch-heavy organization therefore sees one costing policy that applies to every branch, shown
  on the organization settings screen with the branches it covers. The screen says so in plain words
  instead of offering a disabled control, so "can branch X differ" is answered before it is asked, and
  a real need for per-branch policy comes back as a product decision with the reporting consequence
  named.
- One resolver in the module returns the typed resolved policy plus where each value came from
  (organization row or code default). Callers never read the table directly.
- Presets, if introduced, copy their values into the organization row. A later preset change does not
  mutate an existing organization.

## 6. Permissions, audit and history

- Resource `assembly_costing_settings` in `packages/contracts/src/modules/registry.ts`: `read` and
  `update` only. The row is created with the organization, so there is no `create` or `delete`.
  Permission keys follow the existing pattern: `read:assembly-costing-settings`,
  `update:assembly-costing-settings`.
- Defaults: owner and admin read and update; inventory roles read; everyone else none. Same shape as
  the Q14 defaults for `assembly_order`.
- Audit events: `assembly_costing_settings.updated`. Every write appends a history row with actor,
  time, reason and the typed before/after values. History is append-only; a settings row is never
  deleted, only changed.
- Settings screens sit in the organization Settings experience, not the platform-admin shell (#914),
  with en and ar labels and RTL layout.

## 7. What stays blocked

The under- and over-absorption journal treatment is the accountant's answer and it is still open on
#479 (D1 and D2). Until it is recorded:

- no period-end journal is implemented, generated, seeded or auto-posted;
- no statutory or accounting treatment is written into code, fixtures, seeds or defaults;
- `varianceTreatment` stays `null`, and the close-entry settings exist only to represent a policy
  that is not yet usable;
- the close action, when it is built, still needs the post permission, an open period, a balanced
  idempotent entry, explicit user review, and no rewrite of posted or closed records.

The absorption report keeps working throughout. It reads policy and reports numbers; it posts
nothing.

## 8. Snapshot rule at post time

An assembly order records the policy it was posted under: `overheadBasis`, `overheadRateMinor`, the
resolved absorbed account id, and `varianceTreatment` as it stood at post. The report and any later
close entry read the snapshot for orders in that period, so a mid-period policy change cannot
restate a posted order. This is the same rule #914 sets for pricing, discount and tax policy.

**Orders posted before the columns exist.** A null snapshot means legacy, not "use current settings".
The report shows such an order with the policy it actually carried, which is none: it was posted
before any policy existed. It never invents a rate for it, and a later policy change does not restate
it either. Reading a null snapshot as the current settings would rewrite history on the first settings
change, which is exactly what this rule exists to prevent.

## 9. Open questions for #914

1. Key namespace: dotted keys (`assembly.costing.overheadBasis`) or resource-scoped names
   (`assembly_costing_settings.overheadBasis`). The contract needs one convention fleet-wide.
2. History table: module-owned (as drawn above) or the shared before/after audit writer with a typed
   payload. Either works; the choice should match what Agent-002's audit conventions settle on.
3. Effective-dated values: columns on the settings row (as drawn) or a versioned table per domain.
   Columns are enough for four keys; if a module needs many effective-dated values, the shared layer
   should own the pattern rather than each module inventing one.

## 10. Implementation checklist for the slice that follows

1. Contracts: settings schema, defaults, en and ar labels, permission resource.
2. Schema and migration for `assembly_costing_settings` and its history table. The file takes the
   next free number at merge time, under the migration gate on #479; this document names no number,
   because a number written today is wrong by the time the slice lands.
3. Resolver, validation and the mapping checks in section 4, with unit tests per rule.
4. Settings screen in the organization Settings experience, permission-aware.
5. Snapshot columns on the assembly order and the post path writing them, with an integration test
   proving a policy change does not restate a posted order.
6. Report reads the snapshot. No change to posting behaviour beyond the snapshot.

The close entry is not on this list. It starts only after the accountant's answer is recorded and the
entry is separately reviewed.
