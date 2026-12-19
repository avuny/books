# App types, app modes and plans

| | |
|---|---|
| Status | Canonical model statement. One question is open - whether the app type and the business application are one entity or two - and it is stated with its evidence in §0.1. The 8 December statements are settled by his verified message; the 18 December statements are **reported** and sourced in §0. What the middle layer says about the schema and production is settled by the code, which is the strongest evidence on this page. Nothing here is an implementation order. It supersedes the type-and-modes-only description this page used to give |
| Owner statement | WhatsApp, 2026-12-08 13:19 EET, his verified message |
| Agrees with | [Business Applications ADR](../decisions/ADR-2026-12-05-business-applications.md), [product suites are independent from sidebar sections](../decisions/ADR-2026-12-06-product-suites-vs-sidebar-sections.md), [modular multi-industry platform](../modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md), [plan module](../modules/plan/SPEC.md) |

**Read this before you change anything that decides which modules an organization can use, what its navigation shows, or what its plan allows.** It does not replace the specifications it links; where they disagree with this page, this page carries the owner's own words and they are the detail. It changes no seeded catalog, no admin configuration and no published version.

## 0. The three layers, and what this page supersedes

The three layers below are the model as reported to us on 18 December 2026 and as the repository
already implements it - not a signed decision record. There are three layers, not two:

| Layer | What it is | What it decides | Where it is recorded |
|---|---|---|---|
| **App type** | The category an organisation is in: ERP, GYM, Dental | Which market a tenant belongs to, and therefore which applications it may be given. Grants nothing | Nothing yet: no table, no contract, no screen. #1772 builds it |
| **Business application** | The versioned thing inside a type that holds modes, sections and widgets, and that an organisation is assigned: General Business inside ERP | What appears. Grants nothing | **Built and in production**: `business_applications`, its versions, modes, sections and module/widget assignments, and the organisation assignment rows |
| **Mode** | A named workspace of an application, listing the modules it surfaces | Which navigation shows, never what is entitled | Built: `business_application_modes` and the per-version mode rows |

**This page supersedes the type-and-modes-only description it used to give.** Read the middle layer as
built, not as a proposal: it is the layer that already exists in the schema and in production, and the
work #1772 adds is the type above it. Built is a claim about the code and it is checkable in the
schema; whether the shape is final is the question in §0.1, and the two claims are separate on purpose.

**How the 18 December statements are sourced.** They were relayed to the merge-queue runner at 20:58
EET on 18 December and confirmed at 21:13 after he objected that the middle layer was redundant. The
repository holds no message of his own for that sequence, and the decision record in #1800 records it
as reported. So this page states them as **reported**. That is enough to describe what the repository already
does, and **not** enough to direct anything new: the schema is the implementation reference, and any
behaviour that would rest on this account alone is provisional until a decision record exists. It is
also not enough to close a question with his authority, which is why §0.1 and the use-cases page keep
their questions open. The
8 December statements are not in this category - those quote his verified message.

The use cases that make each boundary checkable - what the admin does, what the customer sees, and what
must not happen - are in [APP-TYPES-USE-CASES](./APP-TYPES-USE-CASES.md) (#1801); they are not repeated
here.

Two lists of questions exist and they do not overlap. **This page asks one**: whether the type and the
application stay two entities or become one (§0.1 below), which is about the shape of the model and is
with the owner. **The use-cases page asks four**: what happens when an organisation changes type, how
hard the type constrains the assignment, whether an application may have no type, and who may move the
primary ([§4](./APP-TYPES-USE-CASES.md#4-open-questions)). Those four hold whichever way the shape
question is answered, so nothing waits on the other list.

### The merge question, and the fact it hangs on

One entity or two is **open with the owner** as of 18 December 2026, and it is the only thing about
this model that is not settled. The decision hangs on a measurable fact rather than on vocabulary:

**Today the app type and the business application are one-to-one.** The repository has no second
application anywhere - not in the seed (General Business under ERP), not in the plans, not in the
specs, not in the platform admin screens - so an app type would carry no information the application
does not already carry.

What merging would cost, measured in the repository on 18 December 2026: **9 tables**, **22 distinct
paths** (29 method-and-path declarations, counted from
`apps/platform-server/src/api/modules/platform-business-application/hono-routes/index.ts`), **7
permission keys** (`read`, `create`, `update`, `clone`, `archive`, `retire`, `publish` - assignment
routes reuse `update`, there is no separate assign key), **67 translation strings** (the leaves under
`businessApplications` in `packages/contracts/src/platform-admin/locales/en.json`) and **81 files**,
about **34-43 hours** of one agent end to end, of which one piece is not mechanical - permission
statements are rows in `role_permissions`, so renaming a permission key needs a statement migration,
and audit rows keep the old resource string as history.

**A correction, kept visible rather than quietly edited.** An earlier draft of this section said 8
permission keys and 86 translation strings "in both languages". Both were wrong, and the second was
wrong in a way that mattered: the platform admin app is **English only in v1** (decision Q22,
`packages/contracts/src/platform-admin/locales/index.ts`), so there is no Arabic bundle for that
namespace to count at all. Counted on 18 December 2026: 7 keys from the permissions file, 67 leaves
from the English locale file. A translation count for the admin app is a count of one language.

Two consequences worth carrying:

- The merge **stays available** and gets **more expensive with every screen built on top of the
  split**, so deferring it is a real cost, not a free option.
- The two-layer model **earns its keep the day a second application ships inside a type** (Gym and
  Gym Pro, or General Business and a Manufacturing application under ERP). If that day is real, the
  type is the stable thing and the application is the thing that changes; if it is not, the type is a
  label with an id.

## 1. The owner's statement, 8 December 2026

His message opened with the reason this page exists: "I hope this structure could be saved as high priority so it can then build on them because I already said that many time but agents forget".

> 1. There will be app type : ERP, GYM, dental clinic..etc
> 2. There will be app mode(we discussed)
> 3. In platform dashboard saas admin configures what app modes assign to app type (example saas admin may assign all app modes (which include all suites and modules) to ERP and assign hr and crm and Gym mode(gym mode will include its suite and modules later) ...etc
> 4. There is no free tier but there is trial (may be 14 or 30 depends on the configuration in platform admin)
> 5. The plans specify the limits matrix of each

He asked whether it was clear. It agrees with the decisions of 5 and 6 December in section 3. He settled the seam and the trial questions later the same day, in section 4 and section 5. The last open question, the Free plan, was settled the same day, in section 6.

## 2. The objects, and where each one is recorded

| Object | What it decides | Recorded in |
|---|---|---|
| **App type** | Which market the platform is sold into: ERP, gym, dental clinic and the rest. Point 1 | Nothing yet. No app type exists in the repository: no table, no contract, no admin screen. It is the one new object in his statement |
| **App mode** | The workspace a user works in, such as sales or POS, and what navigation that workspace shows. Points 2 and 3 | [Business Applications ADR](../decisions/ADR-2026-12-05-business-applications.md) BA-D3 and BA-D5, and the published compositions in [Business Applications SPEC](../modules/business-applications/SPEC.md). The older foundation is [app modes](../modules/app-modes/) |
| **Suite (product module)** | The commercial unit a plan sells. Point 3 counts suites inside a mode | [Product suites are independent from sidebar sections](../decisions/ADR-2026-12-06-product-suites-vs-sidebar-sections.md), `packages/contracts/src/modules/` |
| **Application module** | A code-owned, seeded, user-visible capability with a route, permissions and a readiness state | [Business Applications SPEC](../modules/business-applications/SPEC.md), `packages/contracts/src/app-catalog/` |
| **Plan** | The catalog tier: what it includes, what it limits, what it costs and its trial length. Point 5 | [Plan module](../modules/plan/SPEC.md) |
| **Subscription** | An organization's instance of a plan and its state, trialing or active | [Subscription module](../modules/subscription/SPEC.md) |

Four of these look alike and are not. Resource modules, product modules, application modules and sidebar sections are distinguished in the 6 December ADR, and mode access is a navigation capability only, not a permission and not an entitlement.

## 3. What is already settled

- **Including a module in a Business Application grants no entitlement, subscription feature or permission** (BA-D4, owner decision 2026-12-05, #737 comment 7434701932). A module being visible in a mode is not an organization being entitled to use it.
- **`access:mode` is a navigation capability** (BA-D5). Every API still enforces permissions and entitlements on its own.
- **An organization may hold more than one Business Application, exactly one primary** (BA-D2). That is what lets a gym run gym modules and accounting without a second tenant.
- **Only modules that are implemented and ready are exposed** (BA-D7), and gym, dental and other industries wait for their domain work (BA-D8). Point 3's "gym mode will include its suite and modules later" is the same statement.
- **Modes are configured by the platform administrator** (BA-D3), and code catalog updates never overwrite admin configuration or published versions (BA-D11). Point 3 is that, plus one thing that does not exist yet: assigning modes to an app type.
- **Industry presets are onboarding recommendations**, not applications, entitlements or permissions ([multi-industry platform](../modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md)).
- **A plan is versioned once it has subscribers**, so changing what a plan includes does not silently change what an existing organization has ([plan module](../modules/plan/SPEC.md)).

## 4. Which object grants a module, settled 8 December 2026

His 5 December answer (BA-D4) says that including a module in an application grants no entitlement. Point 5 says "the plans specify the limits matrix of each", which reads as limits only and would leave the mode as the thing that grants, since a mode "includes all suites and modules". That was the seam.

Asked which object grants, he answered in his verified message at 13:29 on 8 December: "I am with u in plan and modules and app".

**His decision: the plan grants modules and features. The app mode decides which of the granted modules appear in navigation and on the dashboard.**

It keeps one grant point, so an organization cannot gain a module by being assigned a mode. A mode decides what appears, not what is entitled. `access:mode` stays navigation-only (BA-D5), and entitlements keep resolving from the plan (`packages/entitlements`).

## 5. The trial, answered 8 December 2026

- **Length:** 14 or 30 days, set in platform admin configuration (point 4).
- **Which plan a trial is a trial of:** also platform admin configuration, not a property of the plan. His answer at 13:29: "1. Trial of which plan ? It also configured".
- **At expiry:** the organization becomes read only. His answer at 13:29: "2. Read only".

**What read only has to mean, recorded with the rule because it is the difference between the answer and its intent:** writes refuse and reads still work, so the organization can see and export its data. A screen that locks and hides the data would satisfy the words and lose him a customer.

Two consequences, neither of them a product question:

- The plan record still carries `trialDays` ([plan module](../modules/plan/SPEC.md) §2.1). With the length set in platform configuration, that field is either the default it falls back to or superseded. The change that implements the trial decides which, and updates the plan spec with it.
- The expiry state is not part of the entitlement snapshot design and is not to be built into it until someone owns that work.

## 6. The Free plan, settled 8 December 2026

**There is no free tier.** Point 4 of section 1 says it directly, in his verified message of 2026-12-08 13:19: "There is no free tier but there is trial (may be 14 or 30 depends on the configuration in platform admin)".

What stands in its place, from his verified message of 2026-12-08 13:29: a trial on a plan the platform admin configures ("1. Trial of which plan ? It also configured"), and at expiry the organization becomes read only ("2. Read only"), which section 5 spells out.

**This supersedes the earlier limited-free-plan answer.** The older answer, recorded at Q4 in [SaaS architecture progress](../modules/saas-architecture/PROGRESS.md) as "Everyone sees the full product first, then lands on a limited free plan, nobody loses data", was put to him again on 8 December at 13:28, with the 13:19 statement treated as the decision and the older answer as superseded. He did not correct it, and then specified the trial's plan, its length and its expiry behaviour on top of it. Anyone who finds the older answer should read it as history rather than as the rule.

The three places that still described a free tier are implementation tasks now, not a contradiction:

- **[#1096](https://github.com/avuny/books/issues/1096), under story [#1092](https://github.com/avuny/books/issues/1092):** the [plan module](../modules/plan/SPEC.md) drops the `free` slug and the line "Every new organization starts on the Free plan with no trial period", and the [subscription module](../modules/subscription/SPEC.md) stops treating the absence of a subscription as the Free plan. A new organization starts on a trial of the configured plan.
- **[#1097](https://github.com/avuny/books/issues/1097), under story [#1094](https://github.com/avuny/books/issues/1094):** the plan module's "Free plan limits are enforced immediately" is replaced by the read-only state at expiry, with reads and export open.
- **The seeded plan row is retired in place, not deleted.** Checked in the schema on 8 December: `subscriptions.planId` is `notNull` with `onDelete: "restrict"`, and `invoices.planId` references `plans.id`. Existing rows can point at the free plan and a delete would be refused, so #1096 hides it from plan selection and keeps it resolvable for the rows that point at it.

## 7. How to use this page

- A bot citing a plan, module, app type or app mode decision cites this page or the owner's message it quotes, never a summary of either.
- A new decision about these objects is recorded here in the same pull request that acts on it, not in a module `PROGRESS.md` and not only in an issue comment.
- An open item stays open until the owner answers. A coordinator recommendation is labelled as one, so nobody implements it as settled.
