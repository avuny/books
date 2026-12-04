# Feature entitlements - Specification (draft for owner decisions)

Status: draft, no code. Companion to `SPEC.md` (plans, snapshot, modules) and `PLATFORM-ADMIN-SPEC.md` (admin app). It adds the missing piece the owner raised: a **feature** is not a **permission**. Permissions say what a user may do (`create:item`). Features say what the organization's product can do at all, and some of them change how whole screens and posting rules behave.

Per `SPEC.md` R7, a feature key enters the catalog only together with the code that enforces it. This document plans that work. It changes no code and seeds no keys.

## 1. Vocabulary and the three states

| Term       | Meaning                                                                                                                                 |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Permission | A user action on a resource: `create:item`. Granted by roles. Unchanged by this document.                                               |
| Module     | A unit the customer switches on or off (`purchasing`). Already built (`module.*`).                                                      |
| Feature    | A capability inside a module that can change data shape, required fields or posting rules (`feature.multi_warehouse`). Boolean or enum. |
| Limit      | A number (`limit.items`). `-1` is unlimited. Built in the resolver, not yet enforced.                                                   |
| Add-on     | A paid increment that grants a feature or raises a limit. Already modeled (`addons`, `subscription_addons`).                            |

Every feature has three separate states. They are never merged into one flag.

1. **Plan includes it** (entitled): the plan, an add-on or an admin override grants it. Data in the admin app.
2. **Organization enabled it** (switch): an org admin turned it on in Settings. Stored per organization. A feature that is only plan-gated and has no setup choice can default to on when entitled (flag `needsOptIn` in the registry).
3. **Effective access**: `entitled AND enabled AND every dependency effective`. The only value code may read. It comes with a reason when false: `locked` (not in plan), `off` (entitled, not switched on), `blocked_by_dependency`, `frozen` (was enabled, now not entitled, see section 7; replaces the earlier name winding_down).

This mirrors the module states in `SPEC.md` 3.3, so the resolver, snapshot and the "not in your plan" error (`FEATURE_NOT_IN_PLAN`, R10) are extended, not replaced.

## 2. What the repository has today

Verified in the code on dev:

- **Units.** Every item already belongs to a unit collection with a base unit, created automatically with the item. Extra units carry a conversion factor to the base unit (`unit_collection_units`). All stored quantities are normalized to the base unit, and documents keep their entered unit and factor. The base unit of a collection cannot change once an item uses it. So "multi unit" is already supported in storage. Turning it off is a presentation and validation rule, not a refactor.
- **Warehouses.** `warehouses` with locations (`warehouse_locations`, bins). The first physical warehouse becomes the organization default and is created with the organization. A virtual transit warehouse exists. Documents carry a `warehouse_id` (sales orders keep it nullable). Transfers (`inventory_transfers`, with in-transit events), reservations and per-item warehouse settings exist.
- **Cash and bank.** Customer payments and vendor payments choose a method, `cash` or `bank`. Posting uses the account mapped to the role `CASH` or `BANK`. `account_mappings` allows exactly one account per role per organization. Sales invoices can settle as `receivable`, `cash` or `bank`. Purchase bills settle through vendor payments. There is no way to hold several cash or bank accounts and pick one on a document.
- **Costing.** Each item has a valuation method, `fifo` or `weighted_average`, locked once the item has stock. Batch and expiry tracking are item flags (`is_batch_tracked`, `is_expiry_tracked`) with the rule that batch needs inventory tracking and expiry needs batch.
- **Switches.** `organization_modules` stores module on/off per organization. There is no general per-organization feature switch table yet.
- **Catalog.** `ENTITLEMENT_FEATURE_CATALOG` and `ENTITLEMENT_LIMIT_CATALOG` are empty on purpose. System plans seed modules only.

## 3. Feature registry format

Each registry entry is code (like the module catalog) and is synced into `catalog_features` or `catalog_limits`. Plan values stay data in the admin app.

| Field                | Meaning                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `key`                | `feature.<name>` or `limit.<name>`.                                                                                                  |
| `module`             | Product module it belongs to. A feature is unreachable when its module is not effective.                                             |
| `kind`               | `flag` (boolean), `enum` (ordered values, lowest first), `limit` (number), `addon` (granted only through an add-on).                 |
| `needsOptIn`         | True when the org admin must switch it on and may need setup (warehouses, payment accounts). False when entitlement alone is enough. |
| `dependsOn`          | Other feature or module keys that must be effective. Same rules as R2 to R4.                                                         |
| `touchesPostedData`  | `none`, `new_documents`, `structural`, `irreversible`. Drives the enable and disable rules in section 6.                             |
| `enforcedBy`         | The route group, service or rule that enforces it (R7). A test fails when empty.                                                     |
| `defaultValueNewOrg` | Value for a new organization.                                                                                                        |
| `legacyValue`        | Value for organizations that exist before rollout (R20): on when they already use it, so nothing is taken away.                      |

Org-level state is stored in a new table, proposed name `organization_features`: `org_id`, `key`, `enabled`, `config jsonb` (setup choices such as the chosen enum value), `changed_by`, `changed_at`, plus an activity-log event on every change (`feature_enabled`, `feature_disabled`), like module switches. Overrides (reason and expiry) keep working through `organization_entitlement_overrides`.

## 4. Candidate features

Marked **verified** when the code path is known today, **to verify** when the first implementation task must confirm it in code before the key is seeded.

### 4.1 Features that change behavior (need design)

| Key                                           | Module               | Kind                            | Opt-in                        | Touches data        | What changes                                                                                                                                            |
| --------------------------------------------- | -------------------- | ------------------------------- | ----------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `feature.multi_warehouse`                     | inventory            | flag                            | yes                           | irreversible        | Section 5.1. Pro and above (owner decision D1b). Verified.                                                                                              |
| `feature.bin_locations`                       | inventory            | flag                            | yes                           | structural          | Locations (bins) inside a warehouse. Independent of `multi_warehouse`: a single warehouse can use bins (owner decision D3). Verified.                   |
| `feature.payment_accounts`                    | accounting           | flag                            | yes                           | new_documents       | Section 5.2. Verified.                                                                                                                                  |
| `feature.multi_unit`                          | inventory            | flag                            | no (default on when entitled) | new_documents       | Section 5.3. Verified.                                                                                                                                  |
| `feature.batch_tracking`                      | inventory_advanced   | flag                            | no                            | structural per item | Item flag `is_batch_tracked`. Existing item rule keeps it locked once stock exists. Verified.                                                           |
| `feature.expiry_tracking`                     | inventory_advanced   | flag                            | no                            | structural per item | Depends on `batch_tracking`. Verified.                                                                                                                  |
| `feature.valuation_choice`                    | inventory_costing    | enum `fifo` < `fifo_or_average` | no                            | structural per item | Free of choice: only the default method. Higher: item can pick `weighted_average`. Existing rule locks the method once stock exists. Verified.          |
| `feature.reservations`                        | inventory_advanced   | flag                            | no                            | new_documents       | Stock reservation against sales orders. Verified.                                                                                                       |
| `feature.period_close`                        | accounting           | flag                            | no                            | structural          | Closing accounting periods. To verify.                                                                                                                  |
| `feature.manual_journals`                     | accounting           | flag                            | no                            | new_documents       | Free-form journal entries. To verify.                                                                                                                   |
| `feature.custom_chart`                        | accounting           | flag                            | no                            | structural          | Edit the chart of accounts beyond the starter chart. To verify.                                                                                         |
| `feature.custom_roles`                        | core                 | flag                            | no                            | none                | Create roles beyond the built-in ones. Already named in `SPEC.md`.                                                                                      |
| `feature.data_import` / `feature.data_export` | core (data exchange) | flag                            | no                            | none                | Import and export jobs. Verified module exists.                                                                                                         |
| `feature.tax_rates`                           | sales, purchasing    | flag                            | yes                           | new_documents       | Tax lines on documents (columns exist on sales and purchase documents). To verify scope.                                                                |
| `feature.multi_currency`                      | accounting           | flag                            | yes                           | structural          | Documents in a currency other than the organization currency. Not built (no exchange rates in the schema). Listed so the gap is visible, not scheduled. |
| `feature.approvals`                           | core                 | flag                            | yes                           | new_documents       | Approval steps on documents. Not built. Candidate only.                                                                                                 |
| `feature.api_access`                          | platform             | flag                            | no                            | none                | API tokens, webhooks. Not built. Candidate only.                                                                                                        |

### 4.2 Limits (numbers, checked in the service layer inside the write transaction, R11 and R12)

| Key                          | Scope | Notes                                                                                                                                                             |
| ---------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `limit.users`                | org   | Maps to `managedUsers`, wired today to a stub that returns unlimited.                                                                                             |
| `limit.orgs_per_user`        | user  | Maps to `maxOwnedPerUser`, stubbed today.                                                                                                                         |
| `limit.items`                | org   | Active items.                                                                                                                                                     |
| `limit.warehouses`           | org   | Only meaningful with `multi_warehouse`.                                                                                                                           |
| `limit.documents_per_month`  | org   | **SUPERSEDED 2026-12-02 00:58 (per-type quotas, see 4.2b note).** Decided (D8), corrected 2026-12-02: counts only sales invoices and purchase bills, once, at first successful posting, per calendar month of the posting in the organization timezone. Credit notes, orders and all other documents are not counted. Null is unlimited. See `docs/decisions/DECISIONS-ANSWERS-2026-12-01.md`, section 'Final owner decisions, 2026-12-02'.                                                                          |
| `limit.storage_bytes`        | org   | Decided (D8). Total stored bytes (attachments, import and export files). Hard-blocked on upload. Null is unlimited. Replaces the earlier `limit.storage_mb` name. |
| `limit.audit_retention_days` | org   | A visibility window only, never deletion (`SPEC.md` 2.4).                                                                                                         |

> **SUPERSEDED 2026-12-02 00:58 Cairo (document limit part):** the shared `limit.documents_per_month` described below and its 00:31 counting rules are replaced by independent per-document-type monthly quotas (one `limit.*` key per type, counted at first save including drafts, shared service and ledger). Proposal and matrix awaiting owner approval: `docs/decisions/DOCUMENT-QUOTA-MATRIX-2026-12-02.md`. The storage limit part is unchanged. The text below is kept for history.

### 4.2b Usage limits (owner decision D8)

- **Document counting rules (2026-12-02, supersedes the earlier broader list).** Invoices and bills only, first successful posting only, never given back by cancel, void or reversal. A usage ledger unique per organization, document type and document id decides, inside the same transaction as the posting; only a new ledger row raises the counter. The ledger stores the quota period and timezone used. Only an audited initial historical migration is exempt. A sale finalized offline is always accepted at sync and its usage and overage recorded under the POS finalization timestamp. At the limit, new online invoice and bill postings are blocked and everything else keeps working; UI shows usage, 80% warning and 100% notice.
- **Where the limit lives.** In the plan entitlements as `limit.documents_per_month` and `limit.storage_bytes`, edited in the admin app like every other limit. A missing value or `-1` means unlimited. No new plan table: the owner's note called it `plan_features`, our real table is `plan_entitlements`.
- **Where usage lives.** A new per-organization table `organization_usage_counters`: `org_id`, `key` (the limit key), `period` (`YYYY-MM` for monthly keys, empty for running totals), `used`. The owner's note called it `usage_counters`. One row per org, key and period, updated with an atomic increment in the same transaction as the action it counts, so two parallel requests cannot both pass a limit (R11).
- **Documents per month.** Counts documents when they are issued (posted or confirmed), not drafts, and never decreases when a document is later cancelled. The period is the calendar month in the organization's timezone. A new month starts a new row, so nothing is reset or deleted.
- **Storage.** Total bytes of stored files (attachments, import and export files). Hard-blocked: an upload that would pass the limit is refused with `LIMIT_REACHED` before any bytes are stored. Deleting a file gives the bytes back.
- **At the limit.** Creation is blocked, reads, edits and deletes keep working (R12), and the freeze rules of section 7 do not apply because limits never freeze data.
- **Seeds.** Placeholder values only, set per plan in the starter seed. The owner sets the real numbers in the admin app.
- **Ownership.** The counter table, service and storage hook sit in `packages/entitlements` and the data-exchange module. The document hook is one call inside each issuing service, which belongs to the sales and purchasing owners, so it needs a note on #117 before it is added.

## 5. The three features the owner named

### 5.1 `feature.multi_warehouse` (bins are separate)

Off (single warehouse mode):

- The default warehouse is the only physical warehouse. Documents use it. Warehouse pickers, warehouse columns, transfers and transit are hidden. Stock queries do not need a warehouse filter.
- Creating a second warehouse is blocked with `FEATURE_NOT_IN_PLAN` or `FEATURE_OFF`.
- API callers that pass a `warehouseId` equal to the default still work. A different one is rejected. A missing one resolves to the default.

On:

- Warehouse CRUD, pickers on every stock document, transfers with transit, per-warehouse stock reports, `limit.warehouses`.
- Documents still default to the org default warehouse, so the first-time flow is unchanged.

Enabling: allowed any time. The existing default warehouse stays the default. Nothing is migrated.

Plan rule (owner decision): multi-warehouse is a Pro feature. Below Pro it shows as locked with an "upgrade to Pro" prompt (`showLocked`), not hidden. A Pro organization can enable it.

Disabling (owner decisions D1b, D9): one-way, but locked later than enable time. Enabling multi-warehouse is allowed and can still be switched off while the organization has only its one default warehouse. The lock happens when the **second warehouse is created**: from then on the feature cannot be disabled from the app and the API refuses with `FEATURE_IRREVERSIBLE`. Owner's reason: from the second warehouse on, stock movements and staff assignments per warehouse are hard to unwind. The enable step warns about this. Nothing is deleted if the plan later drops the feature, see section 7.

Bins (`feature.bin_locations`) are a separate feature the organization enables itself (owner decision D3). They are independent of multi-warehouse: a single-warehouse organization can use bins without enabling multi-warehouse, and enabling multi-warehouse does not turn bins on. Bins need no other feature as a dependency. The plan rule for bins is its own row in the matrix, not inherited from multi-warehouse.

Disabling bins (proposal, not decided): bins stay `structural`, not `irreversible`. Turning them off requires every stock line to sit in the warehouse's default bin or have none (blocker list). Reason to reconsider the earlier "irreversible if tied to multi-warehouse" idea: that only held if bins came with multi-warehouse. As a standalone feature they create no per-warehouse staff assignments or transfers, and stock lines can be moved back to the default bin with a precheck.

### 5.2 `feature.payment_accounts` (cash and bank accounts)

User-facing name: "Cash & bank accounts". Decided by the owner (D2). The key `feature.payment_accounts` stays as the internal id.

Today a payment picks `cash` or `bank` and posts to the one mapped account. Off keeps exactly that behavior.

On:

- An account can be marked as a payment account of kind cash or bank (needs a small account attribute or a `payment_accounts` table, not the single-row `account_mappings`). Many are allowed. There are two defaults, named after accounting practice: "Default receipt account" (money in) and "Default payment account" (money out). Each is a cash or bank account chosen in setup.
- When the feature is on, every settlement of money picks a cash or bank account, pre-filled from the matching default (receipt for money in, payment for money out). Applies to: customer payments, vendor payments, and sales invoices that settle straight to cash or bank. Posting then debits or credits that account instead of the mapped one. Receivable and payable accounts are untouched.
- Customer payment: Dr chosen cash or bank account, Cr receivable. Vendor payment: Dr payable, Cr chosen account. Settled sale: the same on the sale side.
- Purchases that are paid on the spot are recorded as a bill plus a vendor payment, so the account is chosen on the payment. This is the answer to "buying reduces a cash or bank account": the reduction happens when the payment posts, always from a named account.

Enabling: needs setup first. The feature cannot become effective until at least one cash or bank payment account exists and both defaults (receipt and payment) are chosen (the "needs setup" step of the switch). Existing draft payments get the matching default account when posted. Posted payments are never rewritten.

Disabling: blocked while unresolved drafts depend on the feature (owner decision D4, general rule in section 6). The blocker list names those drafts. Once none are left, new documents go back to the mapped account. Posted documents keep their accounts.

### 5.3 `feature.multi_unit`

Storage already normalizes to the base unit, so this is a rule on the unit collection, not a refactor.

Off:

- An item has only its base unit. The unit picker is hidden on documents and the unit-collection screen shows the base unit only. Adding extra units to a collection is blocked.
- Existing extra units and documents that use them stay valid and readable. A document line entered in a pack unit still shows its entered unit and factor snapshot.

On:

- Extra units with factors, per-unit prices (`item_unit_prices`), unit pickers on lines.

Enabling: anytime. Disabling: allowed. Collections that already have extra units become read-only (no new extra units, no factor edits). This is "winding down" for data, with no data change.

## 6. Safe enable and disable rules

Every feature has a `touchesPostedData` class. The rule set is generic, so each new feature only declares its class.

| Class           | Enable                                                                                                                              | Disable                                                                                                                                                                                                                                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `none`          | Anytime.                                                                                                                            | Anytime.                                                                                                                                                                                                                                                                                                      |
| `new_documents` | Anytime, after setup if `needsOptIn`. Applies to documents created or posted from then on.                                          | Only when no unresolved draft depends on the feature (owner decision D4). Blockers returned as data. Posted documents are never touched.                                                                                                                                                                      |
| `structural`    | Anytime, after setup if needed.                                                                                                     | Only when a precheck passes. The precheck returns blockers as data (what, how many, a link to fix). No silent data change, no cascade.                                                                                                                                                                        |
| `irreversible`  | Anytime when entitled, after setup if needed. The switch shows a warning and needs an explicit confirmation naming the consequence. | Allowed until the feature's lock event happens (D9: second warehouse, first foreign-currency document). After that, never from the app: the API refuses with `FEATURE_IRREVERSIBLE`. Only a platform admin action with a reason, and only if the owner later decides such a path should exist, could undo it. |

Common rules:

- **Drafts block disabling (owner decision D4, applies to every toggleable feature, whatever its class).** A feature cannot be turned off while unresolved draft transactions depend on it. The API refuses with `FEATURE_HAS_DRAFTS` and returns the blockers as data: what, how many, and a link to each draft so the user can post or delete it. No draft is changed, moved or deleted automatically. "Depends on" is declared per feature (for example a draft payment that picked a cash or bank account). An irreversible feature never disables, so this rule only matters for the other classes.
- A change takes effect through a snapshot recompute in the same transaction (R5) and an activity-log event.
- Disabling a feature other features depend on is refused with the dependents named, unless they are disabled in the same action (R4).
- A feature never deletes data and never rewrites a posted journal.
- A per-item flag (batch, expiry, valuation method) keeps its existing "locked once stock exists" rule. The org-level feature only decides whether the flag can be set on new items.
- Enabling or disabling needs a dedicated permission on the new resource `organization_feature` (`update`), granted to the owner by default. Plan-level changes stay in the admin app.

### Class per feature (owner decision D9)

Not every feature is one-way. Only multi-warehouse and multi-currency are, and they lock at the first real use, not at enable time. Everything else can be switched off, some only while unused.

| Feature                                                                                                | Class                         | Disable rule                                                                                        |
| ------------------------------------------------------------------------------------------------------ | ----------------------------- | --------------------------------------------------------------------------------------------------- |
| `multi_warehouse`                                                                                      | irreversible                  | Locked when the **second warehouse** is created. Before that it can be turned off.                  |
| `multi_currency` (not built)                                                                           | irreversible                  | Locked at the **first foreign-currency document**. Before that it can be turned off.                |
| `multi_unit`                                                                                           | none                          | Always switchable. Presentation and validation rule only.                                           |
| `bin_locations`                                                                                        | structural, only while unused | Allowed when all stock sits in the default location.                                                |
| `batch_tracking`                                                                                       | structural, only while unused | Allowed when no stock is batch-tracked. `expiry_tracking` requires batch, so expiry goes off first. |
| `expiry_tracking`                                                                                      | structural per item           | Item rule already locks it once stock exists.                                                       |
| `period_close`                                                                                         | structural, only while unused | Allowed as a switch that never reopens closed periods. Closed periods stay closed.                  |
| `payment_accounts` (cash and bank)                                                                     | structural, only while unused | Allowed when no posted transaction uses an account.                                                 |
| `valuation_choice`                                                                                     | structural per item           | Item rule already locks it once stock exists.                                                       |
| `tax_rates`, `reservations`, `manual_journals`, `custom_chart`, `custom_roles`, data import and export | new_documents or none         | Switchable, drafts block (D4).                                                                      |

**`canDisable` check.** Every feature declares a `canDisable(orgId)` that returns `{ allowed: true }` or `{ allowed: false, blockers }`. Blockers are data: a code, what blocks it, how many, and a link to fix. The same check covers the D4 draft rule, the dependency rule (another enabled module needs it, D7) and the D9 unused or locked rule. Settings shows the blockers next to the switch, and the API runs the same check, so the screen and the server cannot disagree. It is built together with the per-organization feature switch in phase F1.

## 7. Downgrade and expiry behavior

A plan change, add-on removal or override expiry can remove a feature while the organization uses it.

1. **Preview first.** The existing plan-change preview (`previewPlanChange`) is extended to list every feature that would stop being effective and the data that depends on it (for example "3 extra warehouses, 120 batches"). The buyer confirms with that list on screen.
2. **Freeze, never block, never delete (owner decision D5, global policy for every feature).** A downgrade is never blocked, and no data is ever deleted or silently changed. A feature the plan no longer includes becomes `frozen`:
   - **Read-only.** Everything already there stays visible: warehouses, history, documents and reports.
   - **No new usage.** Creating or editing structure (new warehouses, new transfers, new batches) is refused with `FEATURE_FROZEN`.
   - **Existing drafts are kept but frozen.** They cannot be completed or posted until the feature is back. They can be cancelled when cancelling that kind of draft is allowed.
   - **Upgrade restores everything immediately.** Re-entitling the feature returns it to its earlier state, config and data, because nothing was removed.
   - **A clear notice** appears in every affected module, saying the feature is frozen by the plan and what an upgrade restores.
3. **Backend states.** The effective feature state is one of `enabled`, `frozen`, `never_enabled`. `frozen` means the organization had turned the feature on but the plan no longer includes it. `never_enabled` means it was never on. The three layers stay separate: plan entitlements (what the plan includes), organization settings (what the org switched on) and user permissions (what a person may do). Freezing changes only the first and never rewrites the other two.
   - Class notes: `irreversible` features (multi-warehouse) stay enabled in the data and are only frozen in use. For multi-warehouse, stock stays visible in every warehouse. Issues and receipts that reduce or receive stock in an existing warehouse stay allowed so work does not stop, but there are no new warehouses and no new transfers, and new documents default to the default warehouse. `none` and `new_documents` features freeze the same way, new documents behave as if the feature were off.
4. **Limits** follow R12: over the limit blocks creation only. Reads, edits and deletes work, so the customer can get back under.
5. **Upgrade restores.** Re-entitling a feature returns it to its previous org switch state and config, because the org row was kept.

## 8a. Owner rules on plan content (2026-12-03)

Source: Khaled, WhatsApp 2026-12-03 21:26 Cairo, relayed by Main (wamid `HBgMMjAxMTI4NjYzNjYzFQIAEhggQUM3RDNDN0U5MUNFOUNDQTM2OEExQTcxNzY0MTZEMTgA`).

- CRM and HR (`crm`, `hr_core`, `hr_leave` and the modules that depend on them) are included on Pro and Max. They are not on Free or Starter. The plan content is editable data in the admin app.
- The 14-day free trial enables every module and every feature, whatever the target plan.
- The development seed enables CRM and HR for the dev organization so the sidebar shows them after migrate and seed.

How it is built:

- `CRM_HR_MODULES` (`crm` and every `hr_*` module) are in the starter modules of Pro and Max (`system-plans.ts`). Plans that already exist get them once through `backfillStarterModules` on the deploy seed, tracked in `metadata.moduleBackfill`. Insert only, so an admin who later removes one is not overruled.
- The trial rule lives in the snapshot recompute (`withTrialEntitlements`): while a subscription is `trialing` and `trialEndsAt` is in the future, every switchable module and every boolean feature resolves on. Limits and enum features keep the plan's value. No plan data is rewritten, so when the trial ends the organization resolves to what its plan includes (the sweep recomputes at trial end).
- The dev seed (`seedDevCrmHr`) adds entitlement overrides for CRM and HR to every organization, and only when `NODE_ENV` is `development`. A deploy seed never runs it.

## 8. Proposed starter matrix (editable data)

Plans stay configured in the admin app. These are starter values for the seed (insert only what is missing, as `system-plans.ts` does) and are a proposal for the owner to change. Legacy keeps everything the organization uses today (R20).

| Feature or limit                                    | Free                   | Pro                 | Max             | Legacy          |
| --------------------------------------------------- | ---------------------- | ------------------- | --------------- | --------------- |
| Multi unit                                          | no                     | yes                 | yes             | yes             |
| Batch tracking                                      | no                     | yes                 | yes             | yes             |
| Expiry tracking                                     | no                     | yes                 | yes             | yes             |
| Reservations                                        | no                     | yes                 | yes             | yes             |
| Payment accounts (many cash and bank accounts)      | no                     | yes                 | yes             | yes             |
| Multi warehouse (one-way from the second warehouse) | locked, upgrade to Pro | yes                 | yes             | yes             |
| Bin locations                                       | no                     | no                  | yes             | yes             |
| Valuation choice                                    | default method only    | default method only | fifo or average | fifo or average |
| Period close                                        | no                     | yes                 | yes             | yes             |
| Manual journals                                     | no                     | yes                 | yes             | yes             |
| Custom chart of accounts                            | no                     | no                  | yes             | yes             |
| Custom roles                                        | no                     | yes                 | yes             | yes             |
| Data import / export                                | export only            | yes                 | yes             | yes             |
| Tax rates                                           | yes (to confirm)       | yes                 | yes             | yes             |
| `limit.users`                                       | 2                      | 10                  | 50              | -1              |
| `limit.items`                                       | 100                    | 5,000               | -1              | -1              |
| `limit.warehouses`                                  | 1                      | 5                   | 20              | -1              |
| `limit.orgs_per_user`                               | 1                      | 3                   | 10              | -1              |
| `limit.audit_retention_days`                        | 30                     | 365                 | -1              | -1              |

Owner decision D6: this matrix is approved as the starter seed. What matters is that it stays editable in the admin app. Still open: tax rates on Free are set to yes for now and need a final answer. Numbers are placeholders, not market data. Plans and prices need the owner's input (`SPEC.md` matrix note).

## 8b. Setup wizard and Settings (owner decision D7)

Both, with one source of truth. Plan decides what an organization can use. The organization's choice decides what is on.

- **Settings > Modules is the source of truth.** It lists modules (and features) with the same logic as the wizard: on, off, locked by plan, needs another module.
- **The setup wizard is a one-step shortcut into it.** The user picks a business type, a module preset is preselected, and only what the plan allows is shown. Locked items are visible with an upgrade hint. The step can be skipped, and then the plan's default core modules apply.
- **Enabling seeds defaults** for that module (for example default accounts or settings the module needs).
- **Disabling keeps all data.** It is blocked while another enabled module depends on it, or while unresolved drafts depend on it (D4). The blocker list is returned as data.
- **The registry gets a `requires` field** (list of module or feature keys). It feeds the dependency check, the locked-state hint and the wizard preset.
- **Enforced in the API**, not only in the sidebar. A hidden menu item is never the guard (section 9).

Schema mapping. The owner's note named three tables from outside our code. Against the real schema on dev:

| Name in the note        | What exists                                                                                           | Use                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `plan_features`         | `plan_entitlements` (per plan version, keyed by catalog key)                                          | Plan decides what can be used. No new table.                                 |
| `org_feature_overrides` | `organization_entitlement_overrides` (admin overrides) and `organization_entitlements` (the snapshot) | Overrides stay admin-only. The org's own choice is a different thing, below. |
| `organization_modules`  | `organization_modules` exists (module on/off per organization)                                        | Keep for modules. Features need a per-organization switch, to design in F1.  |

Only the per-organization feature switch is missing; it is added in phase F1 with the `requires` field on `catalog_modules` and `catalog_features`. No other table is needed. Plan entitlements, organization settings and user permissions stay separate (D5).

## 8b. Setup wizard and Settings (owner decision D7)

Both, with one source of truth. Plan decides what an organization can use. The organization's choice decides what is on.

- **Settings > Modules is the source of truth.** It lists modules (and features) with the same logic as the wizard: on, off, locked by plan, needs another module.
- **The setup wizard is a one-step shortcut into it.** The user picks a business type, a module preset is preselected, and only what the plan allows is shown. Locked items are visible with an upgrade hint. The step can be skipped, and then the plan's default core modules apply.
- **Enabling seeds defaults** for that module (for example default accounts or settings the module needs).
- **Disabling keeps all data.** It is blocked while another enabled module depends on it, or while unresolved drafts depend on it (D4). The blocker list is returned as data.
- **The registry gets a `requires` field** (list of module or feature keys). It feeds the dependency check, the locked-state hint and the wizard preset.
- **Enforced in the API**, not only in the sidebar. A hidden menu item is never the guard (section 9).

Schema mapping. The owner's note named three tables from outside our code. Against the real schema on dev:

| Name in the note        | What exists                                                                                           | Use                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `plan_features`         | `plan_entitlements` (per plan version, keyed by catalog key)                                          | Plan decides what can be used. No new table.                                 |
| `org_feature_overrides` | `organization_entitlement_overrides` (admin overrides) and `organization_entitlements` (the snapshot) | Overrides stay admin-only. The org's own choice is a different thing, below. |
| `organization_modules`  | `organization_modules` exists (module on/off per organization)                                        | Keep for modules. Features need a per-organization switch, to design in F1.  |

Only the per-organization feature switch is missing; it is added in phase F1 with the `requires` field on `catalog_modules` and `catalog_features`. No other table is needed. Plan entitlements, organization settings and user permissions stay separate (D5).

## 9. Enforcement design (for later, not built)

- One shared entitlement port in `packages/entitlements`: `isEffective(orgId, key)`, `limitOf(orgId, key)`, with the reason when false. Backed by the snapshot, so no extra query per request.
- Modules: a `requireModule(key)` route middleware per route group (R9). Features: service-level guards at the exact place the behavior changes, using the port through each module's existing dependency injection (the CRM `ModuleGate` pattern). Limits: the real implementations replace the stubs for users and organizations per user.
- Errors: `MODULE_NOT_ENABLED`, `FEATURE_NOT_IN_PLAN`, `FEATURE_OFF`, `LIMIT_REACHED` with the key and state, in English and Arabic.
- UI: the web app reads effective features from the same snapshot endpoint the sidebar uses and hides or locks controls. The server stays the authority.
- The admin app matrix shows every feature with its module, kind, dependency and `enforcedBy`, and refuses a plan that breaks a dependency (PA-R9).
- Background jobs, imports and API clients use the same checks (R15).

## 10. Implementation phases (proposal)

| Phase | Work                                                                                                                                                                                              | Risk                                            |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| F0    | Decisions D1 to D8 below. Confirm the "to verify" rows against the code.                                                                                                                          | none                                            |
| F1    | Resolver and snapshot support for `feature.*` states; `organization_features` table; shared port; real limits for users and organizations per user; `requireModule` gates on the ungated modules. | touches every module route group, one line each |
| F2    | `multi_unit` (smallest): rule on unit collections, UI hide.                                                                                                                                       | low                                             |
| F3    | `payment_accounts`: account attribute or table, document field, posting change, setup step.                                                                                                       | medium, touches posting                         |
| F4    | `multi_warehouse` and bins: single-warehouse mode, prechecks, UI.                                                                                                                                 | highest, touches many screens and stock queries |
| F5    | Batch, expiry, valuation choice, reservations, accounting features as gates.                                                                                                                      | low to medium                                   |
| F6    | Plan preview extension for downgrades, admin matrix columns, starter seed.                                                                                                                        | low                                             |

Other bots own sales, purchasing and inventory screens (fleet rules). F1 to F5 need a note on #117 and agreement with the owning bot before touching their modules.

## 11. Open decisions for the owner

- **D1.** Is the three-state model (plan includes, org enabled, effective) what you want, including that a plan can include a feature the org has not switched on?
- **D2.** Answered. Feature name "Cash & bank accounts". Both customer-side settlements (payments, settled sales) and vendor payments pick an account, with a "Default receipt account" and a "Default payment account".
- **D3.** Answered. Bins are a separate feature the organization enables, usable by a single-warehouse organization, not part of multi-warehouse. Bins stay `structural` (proposal, see section 5.1 and the irreversible list).
- **D4.** Answered. A feature cannot be disabled while unresolved draft transactions depend on it: block, with the list of blockers. This is a general rule for all toggleable features (section 6).
- **D5.** Answered. Freeze, never block a downgrade, as a global policy for all features. Never delete data. Read-only on frozen features, no new usage, existing drafts preserved but frozen (cancellable if cancelling is allowed), upgrade restores everything immediately, clear notice in the affected module. Backend states `enabled`, `frozen`, `never_enabled`. Plan entitlements, org settings and user permissions stay separate (section 7).
- **D9.** Answered. Multi-warehouse and multi-currency are one-way, locked at the second warehouse and the first foreign-currency document, not at enable time. Multi-unit stays switchable. Bins, batch, period close and cash and bank are switchable only while unused. Built as a `canDisable` check that returns blockers, shown in Settings (section 6).
- **D6.** Answered. The section 8 matrix is approved as the starter seed and stays editable in the admin app. Tax rates on Free: yes for now, still to confirm.
- **D7.** Answered. Both: Settings is the source of truth, the setup wizard is a skippable one-step shortcut into it (section 8b).
- **D8.** Answered (document quota part SUPERSEDED 2026-12-02 00:58 Cairo by independent per-document-type monthly quotas; storage part unchanged). Yes to both. Documents per month counts issued documents only, per calendar month. Storage is total bytes, hard-blocked on upload. Both are limits in the plan entitlements (null is unlimited), tracked with usage counters. Seed placeholder numbers; the owner sets real ones in the admin app (section 4.2b).
