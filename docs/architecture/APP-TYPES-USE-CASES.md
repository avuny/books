# App types, business applications and modes: the model and its use cases

| | |
|---|---|
| Status | Working statement of the model and its boundaries. The canonical object model is [App types, app modes and plans](./APP-TYPES-MODES-PLANS.md); this page adds the middle layer, the use cases that test it, and the boundaries an implementer must not cross |
| Owner statement, **reported** | 18 December 2026: relayed to the merge-queue runner at 20:58 EET and confirmed at 21:13 after he objected at 21:12 that the middle layer was redundant and then decided it stands. **Read this as reported, not as a primary record.** The repository holds no message of his own for the 18 December sequence: the decision record in #1800 records it as reported too. The 8 December statements on the canonical page are a different case - those quote his verified message |
| Agrees with | [Business Applications ADR](../decisions/ADR-2026-12-05-business-applications.md) (BA-D1 to BA-D11), [app types, app modes and plans](./APP-TYPES-MODES-PLANS.md). The 18 December decision record lives in #1800 (`docs/decisions/ADR-2026-12-18-default-application-for-new-organisations.md`) and is not on this branch, so it is named by PR rather than linked |
| Builds | #1772 (app type as data, an organisation carrying one), #1785 (a new organisation starts on General Business) |

Read this before changing anything that decides which applications an organisation may be given,
which modes it can open, or what appears in its navigation. It is written for someone who has never
seen the conversation that produced it: the boundaries below are the part that is expensive to get
wrong, and each one is stated as a use case so that a wrong implementation is visibly wrong rather
than a footnote.

## 1. The three layers, one definition each

- **App type** is the category an organisation is in: ERP, GYM, Dental. It is data an administrator
  creates and names, not a code constant. It decides which market a tenant belongs to and therefore
  which applications it may be given. It grants nothing.
- **Business application** sits inside an app type. It holds modes, sections and widgets, it is
  versioned, and it is the thing an organisation is assigned: General Business inside ERP, a gym
  application inside GYM, a dental one inside Dental. It decides what appears. It grants nothing.
- **Mode** belongs to a business application. It lists the modules it surfaces, in order, grouped
  into sidebar sections, with the widgets that belong to it. A mode is navigation only. It grants
  nothing.
- **The plan grants.** Modules, features and limits resolve from the organisation's plan and
  subscription (`packages/entitlements`). That is the only grant point in the product.

**Vocabulary, and it is a rule rather than a preference.** Use *app type* for the category and
*business application* for the thing inside it. Do not write "business application type": it is a
third name for the second concept, and the next person will build against the wrong one. Where older
code or docs say "business application" for what is now the type, that is a rename to do, not a
second object.

## 2. Use cases

Each row is a thing the product must do, followed by what must never happen. The right-hand column is
the reason this page exists: every entry there is a way an implementation can look correct and be
wrong.

### 2.1 A new organisation created with nothing configured

| | |
|---|---|
| **What the admin does** | Nothing. No type, no application, no mode, no plan is configured anywhere. |
| **What the customer sees** | The organisation comes up on the shipped default plan, carrying the ERP app type's General Business application, with its modes available in the navbar switcher. |
| **What must not happen** | The organisation comes up with no application and therefore no switcher (the state of all 19 production organisations on 18 December 2026); or the default assignment grants a module the plan does not include. |

Enforced by: the creation path (`assignDefaultAppMode`) reads the new-organisation defaults, and the
assignment writes `source: "creation"`. It is idempotent on (organisation, application), so a repeated
creation pass or a backfill that got there first writes one row. #1785 carries the criterion.

### 2.2 An ERP organisation and a gym organisation side by side

| | |
|---|---|
| **What the admin does** | Creates two app types, ERP and GYM. Creates General Business inside ERP and a gym application inside GYM. Assigns the ERP organisation the General Business application, and the gym organisation the gym application. |
| **What the customer sees** | Each organisation's switcher lists only the modes of its own application. The ERP tenant never sees a gym mode; the gym tenant never sees ERP's. |
| **What must not happen** | An organisation is offered an application that belongs to a different type; or a mode from one application leaks into another organisation's navigation because modes are resolved globally rather than through the assignment. |

Enforced by: the assignment row per organisation (`organization_business_applications`), the
effective mode set resolving from the organisation's assigned applications, and the platform admin
application picker being filtered to the organisation's type (#1772).

### 2.3 A second gym application carrying a different mode set

| | |
|---|---|
| **What the admin does** | Publishes a second version of the gym application (or a second gym application inside GYM) whose modes differ - say a class-booking mode is added and a membership mode is removed. Assigns it to a new organisation, or rolls it out to an existing one explicitly. |
| **What the customer sees** | An organisation on the new version sees the new mode set. An organisation still pinned to the previous version sees the previous one. Both keep working. |
| **What must not happen** | Publishing changes what an existing organisation sees without an explicit rollout; or the two versions share mutable mode rows, so editing one edits the other. |

Enforced by: published versions are immutable and edits clone to drafts (BA-D11); rollout is
previewed, explicit, audited and reversible; the assignment pins a version.

### 2.4 Changing a composition while organisations are already on it

| | |
|---|---|
| **What the admin does** | Edits a draft, publishes it, and previews the rollout. |
| **What the customer sees** | Nothing changes until the rollout reaches them. When it does, the change is recorded and reversible, and a stored mode preference that no longer exists falls back to the primary application's default mode rather than to an error or a blank screen. |
| **What must not happen** | A publish silently changes live organisations; or a mode removed by the new version leaves the organisation pointing at nothing; or the rollout rewrites an assignment an administrator made by hand. |

Enforced by: the rollout preview and per-organisation transactions, the fallback resolver, and the
rule that a backfill never overwrites an admin assignment.

### 2.5 An organisation changing type

| | |
|---|---|
| **What the admin does** | Sets the organisation's type from ERP to GYM. |
| **What the customer sees** | Open question, see section 4. What is decided: an organisation carries exactly one type, and the applications it may be given are the applications of that type. |
| **What must not happen** | Changing the type silently drops the organisation's current application and leaves it with no modes; or the old type's modes stay reachable through a bookmark after the change. |

Enforced by: nothing yet for the transition itself. `organizations.app_type_id` is nullable:
creation, the General Business assignment seed and the backfill populate it from the assigned
application's type (only ever filling a null, never overwriting an admin classification), so a
null means "not classified yet" - either no admin has classified the organisation, or the
assigned application itself is unclassified, in which case creation and the seed log
`organization.default_application_untyped` rather than copying the null silently (#1965).
The transition rules are the open question in section 4.

### 2.6 The boundary case: a mode surfacing a module the plan does not grant

| | |
|---|---|
| **What the admin does** | Publishes a mode that lists a module - say `sales` - which is not in the plan of an organisation that carries the application. |
| **What the customer sees** | The entry appears in navigation marked as locked, and opening it says the module is not part of the plan. The rest of the mode works. |
| **What must not happen** | The mode grants the module, or the entry is hidden as though it did not exist, or the API serves data because navigation implied access. A mode must never widen what the plan grants. |

Enforced by: the plan resolving entitlements (`packages/entitlements`), the module gate refusing with
`MODULE_NOT_ENABLED` / `MODULE_NOT_IN_PLAN` on the API, and `access:mode` remaining navigation only
(BA-D5). Switching a module on is refused with `MODULE_NOT_IN_PLAN` when the plan does not entitle it
(`packages/entitlements/src/module-switch.ts`), which is the same rule from the other side.

### 2.7 What each layer may never do

| Layer | Must never | Because |
|---|---|---|
| App type | Grant a module, a feature, a limit or a permission | It is a category; the plan grants (BA-D4) |
| Business application | Grant anything, or be assignable to an organisation of another type | It decides what appears, and the type constrains the choice |
| Mode | Grant a module, or authorise an API | Navigation only (BA-D5); every API enforces permissions and entitlements itself |
| Plan | Decide what appears in navigation | It grants; navigation follows the assigned application's modes |

## 3. Where each rule lives in the code

- Creation and default assignment: `apps/server/src/api/modules/organization/organization.service.ts`
  (`startDefaultSubscription`, `assignDefaultAppMode`), `packages/db/src/business-applications.ts`
  (`assignFirstOrganizationApplication`, `publishedApplicationForMode`,
  `publishedApplicationForKey`).
- The assignment row and its constraints: `packages/db/src/schema/platform/business-applications.ts`
  (one active primary per organisation, `source`, `status`).
- Entitlements: `packages/entitlements` (`recompute`, `module-switch`, `subscription-start`).
- The defaults document: `packages/contracts/src/entitlement/new-org-defaults.ts` and
  `packages/entitlements/src/new-org-defaults.ts` (single reader and writer).
- The mode switcher and workspace response: `apps/server/src/api/modules/workspace`, and the web
  shell's navbar.

## 4. Open questions

**What is settled and what is not.** The two layers themselves are settled: an app type holds business
applications, an application holds modes, the type grants nothing. One question about the shape of that
model is with the owner and is stated on the canonical page: whether the type and the application stay
two entities or become one. Everything below holds either way, so none of it waits on that answer, and
that answer does not wait on any of it.

Each question below is stated with what it would change, so nobody has to guess whether it was decided.

1. **May an organisation change its type, and what happens to its applications?** Half answered, and
   the half that is open is deliberate. He is **reported** to have ruled on 18 December 2026 (the
   sourcing note at the top of this page applies: reported, not a primary record): setting a type on an
   organisation that carries **no** application assignment works normally, and setting one on an
   organisation that **already** carries an application is **refused** with an explicit "the rule for
   this case is not defined yet" - not ignored, not half-applied. The refusal is the signal that the
   rule is needed. What is still open is the rule itself: keep the current application (now of the
   wrong type), remove it, or require a new pick in the same action, and whether the transition needs
   its own audit row.
2. **Is the type a hard constraint or a filter with an override?** The model says the admin is
   offered only applications of the organisation's type. Whether the API refuses another type's
   application outright, or allows it behind a permission, is not decided. It changes the service
   error codes and the permission registry.
3. **Can an application exist with no type?** `business_applications.app_type_id` is nullable so the
   migration is safe. Whether that stays legal for new rows, or every new application must name a
   type, is not decided. It changes the admin editor's validation only.
4. **Which application is primary when an organisation carries more than one?** Today the assignment
   table allows several with exactly one primary, and the primary decides the fallback mode
   (BA-D2). Whether a type change or a rollout may change the primary without an explicit admin
   action is not decided.
