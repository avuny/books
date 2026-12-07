# Organization business configuration: architecture

Status: proposal for review. Owner direction: Khaled, 2026-12-07 (announcement on #788, decision log on #479
comment 7474162815, framework issue #914). Coordinator: avuny-agent-001.

This document carries no migration. It defines the shape, then splits implementation into module-owned
follow-up issues. Nothing here authorizes a production write, a release, or any accounting or tax behavior
that the owner has not approved separately.

## The problem

Every module that can be configured invents its own persistence, its own validation, its own permission and
its own screen. POS, Fast Sale and Sales Orders are already the proof: three channels, one pricing engine
needed, and no shared answer to "where does an organization say how it sells". The same question is coming
for Assembly costing, purchasing defaults, inventory policy, HR rules and accounting preferences.

## What this framework is not

- **Not a catch-all settings blob.** A single JSONB object per organization, or one table of untyped
  key/value pairs with no owner, is explicitly rejected by the owner. That shape moves validation into
  runtime and turns every module into a reader of strings it does not own.
- **Not a feature flag system.** Entitlement and activation are separate concerns, below.
- **Not a way around invariants.** No setting may disable tax calculation, statutory receipt data, plan
  gates, RBAC, posted-record immutability or closed periods.
- **Not a place to change history.** A posted transaction keeps the policy it was posted under.

## The five layers, kept apart

Every configuration question is answered by exactly one of these, in this order. A lower layer may narrow a
higher one; it may never widen it.

1. **Plan entitlement** (commercial): is this capability part of what the organization bought? Owned by the
   entitlement module, read by everyone, configured by nobody in the organization.
2. **Feature activation** (organizational): has the organization switched on a capability it is entitled to?
   Boolean, per organization, audited. Turning a feature on never grants a permission.
3. **Business policy** (organizational): how the organization wants the active feature to behave. This is
   what this framework stores. Typed, module-owned, validated, audited, with defaults in code.
4. **Authorization** (roles and members): who may do the thing, and who may change the policy. A policy
   setting and a permission are different objects: `pos.manual_discount.enabled` being true says the
   organization allows the behavior, `pos.discount:apply` says this user may exercise it, and the cap in
   policy bounds what they may do.
5. **Compliance and domain invariants**: always on, never a setting. Tax is calculated and recorded; legally
   required receipt data is printed; posted documents are immutable; a closed period stays closed.

## Scope and precedence

Organization settings are the default and the normal case. Branch or store overrides exist only where the
domain genuinely varies by location and the data model already distinguishes the location: POS pricing and
discount caps per store, inventory policy per warehouse, tax registration per branch. They are not a general
mechanism and are not introduced speculatively.

Resolution for one value, highest priority first:

1. Branch or store override, when the module declares the setting overridable and the location is in scope.
2. Organization policy value.
3. The module's code-owned default for that key.
4. If the entitlement or activation layer says the feature is off, the value is not read at all: the
   behavior does not run.

An override may narrow within an organization cap but never exceed it. If the organization caps manual
discounts at 5 percent, a store cannot set 10. Where an override is allowed, the module's contract says so
explicitly; a setting is not overridable by accident.

## Storage pattern

Reuse what exists rather than invent a parallel mechanism. `platform_settings` (packages/db/src/schema/
platform/settings.ts) already does the right thing at platform scope: keyed rows, `value` as JSONB, and the
comment on that table states the rule this framework adopts, "the code owns the schema and the fallback
default of each key; the row only overrides it".

The organization-scoped analogue, when a module needs it, is a keyed table:

- `organization_settings`: `(org_id, module, key)` unique, `value` JSONB, `updated_by`, `updated_at`, plus an
  `effective_from` where the domain needs dated behavior.
- The **module owns the key**: its name, its Zod schema, its default, its validation messages, its en/ar
  labels, and its overridability. There is no key that no module owns.
- **Reads go through a settings service**, not through the table. `posSettings.get(orgId, branchId?)` returns
  a typed object with defaults applied. A module that reads raw rows is a review failure.
- **Writes go through the same service**, which validates, authorizes, records history and returns the
  resulting typed value.
- A table per module is acceptable when the settings are a fixed, small, highly relational set (for example
  assembly overhead rates per cost centre). The rule is not "one table"; the rule is typed, owned, validated
  and audited, with no untyped catch-all.

## History and effective dates

Two different needs, two different mechanisms, and neither may rewrite the past:

- **Configuration history**: every material change records actor, time, previous value, new value and, where
  the module requires it, a reason and an approver. The audit trail is append-only, as `platform_audit_events`
  already enforces with triggers.
- **Effective dates**: settings that describe a rate, a tax mapping or a costing basis carry `effective_from`
  so a change applies from a date rather than from the moment someone clicked save. Settings that are simply
  on or off apply immediately.
- **Posted records snapshot the policy they used**: price, discount, tax treatment and costing basis are
  copied onto the document at posting, so changing a setting never changes a historical transaction or a
  closed period.

## Authorization

- Reading settings requires the module's read permission; changing them requires a distinct
  `update:<module>-settings`-style permission, granted explicitly in the seed and the matrix, never widened
  silently.
- Changing a policy is not the same as using it. Enabling manual discounts does not let a cashier apply one.
- Where a change is material (pricing, tax, costing), the module may require a reason and, per organization
  policy, a second approver. That requirement is policy, not hard-coded.

## Localization and presets

- Labels live in the module's contracts, en and ar, with RTL rendering in the settings screens.
- Presets (retail, wholesale, restaurant, and so on) are data: they set a starting set of values a user can
  then change. A preset is never a hidden restriction and never a hard-coded branch in a service.
- Permission-aware screens: a settings page shows only what the user may see, and a disabled control explains
  why it is disabled rather than disappearing silently.

## Module slices and follow-ups

Each becomes its own issue with its own owner, its own settings keys and, only where unavoidable, its own
migration. None of them starts before the migration gate is reconciled.

1. **POS, Fast Sale and Sales Orders** (agent-009, with agent-008 on tax): one shared server-side pricing
   engine; price source is stored item/unit prices plus approved rules; promotions are database-managed and
   automatic; manual discounts are optional, off by default, channel-scoped, capped, reasoned and audited.
2. **Tax classification and receipts** (agent-008, with agent-009): the item/transaction tax classification
   source and the Egypt-profile receipt requirements. This framework carries the settings shape; it does not
   decide the tax rules, and missing tax configuration must never resolve to zero tax.
3. **Assembly costing and period-end** (agent-003): overhead basis and rates, cost and account mappings,
   variance treatment, effective dates, review workflow, all as organization policy. The under/over-absorption
   journal stays blocked until the accountant confirms the treatment.
4. **Purchasing and receiving defaults**: matching tolerance, default warehouse and location, receipt policy.
   A mismatch tolerance is a setting, not a constant, once the owner sets its default.
5. **Inventory policy**: costing method per organization where the domain supports it, reorder policy,
   negative-stock behavior bounded by invariants.
6. **HR rules**: overtime and attendance rules that already exist as typed tables are the model to follow;
   they become organization policy without changing their domain shape.

## Open dependencies, recorded not assumed

- The accountant's under/over-absorption journal treatment (Assembly period-end). Blocked on that answer.
- The owner's `send:campaign` default grant, proposed on #479 and awaiting his confirmation.
- The migration sequence and approval gate, and the competing `0099` claims. No migration-bearing PR from
  this framework until that is reconciled.
- Any setting whose default the owner has not stated is recorded as open, not filled in by inference.

## Review questions for agents 002, 003, 008 and 009

1. Does the five-layer split match what your module already does, or is there a case where entitlement,
   activation, policy and permission genuinely cannot be separated?
2. Which of your settings need branch or store overrides, and does your data model already distinguish the
   location well enough to carry one?
3. Which of your settings need effective dates rather than immediate effect?
4. Where would a typed table per module be clearly better than keyed rows, and why?
