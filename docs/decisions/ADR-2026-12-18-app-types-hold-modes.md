# ADR: an app type holds modes, and a new organisation starts on the ERP app type

| | |
|---|---|
| Status | Accepted |
| Date | 2026-12-18 |
| Owner | Khaled |
| Supersedes | The two-layer description given to the owner earlier on 18 December 2026, in which a category sat above a separate business application that held the modes |
| Related | [Business Applications ADR](./ADR-2026-12-05-business-applications.md); APP-TYPES-MODES-PLANS; #1088, #1089, #1229, #1269, #1772, #1785 |

## Context

The repository has modes with real composition behind them: `business_applications`,
`business_application_versions`, the version's modes, their sections and the module assignments that
make a mode's sidebar. What it does not have is the category above them, and an organisation does
not carry one: `appType` appears in no schema.

On 18 December 2026 the owner was asked how app types and business applications relate, and he
rejected the answer he was given - a category above a separate application - because it introduced a
layer the product does not need. He settled the model as app type, then modes, then modules.

The same evening, and separately, he confirmed that a new organisation should start on General
Business. In production that combination had left every organisation with nothing: the General
Business application exists and is complete (5 modes, 15 sections, 44 modules) and was assigned to
nobody, so a new organisation opened with no modes and no mode switcher.

## Decision

**One model, two concepts.** An **app type** is the category an organisation is in: ERP, GYM, Dental.
A **mode** belongs to an app type and lists the modules it surfaces. The **plan** grants the modules;
a mode only decides what appears. There is no layer between the type and its modes.

1. The existing business-application row **is** the app type. General Business is the ERP app type.
   Versions, modes, sections, module assignments and assignment rows keep their meaning, so nothing
   is migrated in meaning and no work is discarded; the change is the name and the one-to-one shape
   (#1772).
2. An organisation carries **one** app type.
3. A new organisation is assigned the **ERP app type** by default when no administrator has saved a
   mode: `DEFAULT_NEW_ORG_DEFAULTS.defaultAppTypeKey` is the General Business key, and
   `assignDefaultAppMode` resolves that type's published version at creation time. A saved default
   mode still wins.
4. **An assignment grants nothing** (owner's rule, 5 December 2026). No entitlement row is written
   and no module is granted; the plan is the only thing that grants, and the mode only decides what
   appears.
5. Assigning is **idempotent**: the same (organisation, app type) returns the existing row rather
   than writing a second one, so a repeated creation pass or a backfill that got there first cannot
   double-assign.
6. The saved defaults document may omit the field; absence means "no opinion" and resolves to the
   shipped default, while an explicit `null` means none. A document saved before the field existed
   therefore keeps its saved plan and mode.

## Consequences

- A brand-new organisation created with nothing configured comes up on the default plan, with the
  ERP app type's modes and the switcher in the navbar (#1785).
- #1772 is revised to build app type -> modes -> modules, with the admin screen configuring the modes
  of a type and the modules and widgets each mode carries. The type-to-applications slice is dropped.
- The platform admin screen does not expose `defaultAppTypeKey` yet. The shipped default is what a
  fresh environment gets, a saved mode overrides it, and an opt-out is expressible in the API today.
- Existing organisations are unchanged. Bringing them onto the ERP app type is the dry-run-first
  backfill recorded as BA-OPEN-4 in [DECISIONS-OPEN.md](../modules/business-applications/DECISIONS-OPEN.md),
  and it still needs the platform admin API deployed and an explicit production go.

## Record

Owner decisions of 18 December 2026, relayed to the merge-queue runner that evening: General
Business as the default for a new organisation (20:56 EET), and the model as app type -> modes ->
modules, with no middle layer (21:11 EET), which supersedes the two-layer description he was given
earlier the same evening. This file records the implementation meaning of those decisions; the owner
posts his own decisions through avuny.
