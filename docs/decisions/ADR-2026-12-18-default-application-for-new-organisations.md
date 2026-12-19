# ADR: a new organisation starts on General Business

| | |
|---|---|
| Status | Reported - provisional until a decision record exists (see Record) |
| Date | 2026-12-18 |
| Owner statement | **Reported**, 18 December 2026 - not a primary record; the repository holds no message of his own for that sequence |
| Related | [Business Applications ADR](./ADR-2026-12-05-business-applications.md); Business Applications SPEC 2.1; #1088, #1089, #1229, #1269, #1785 |
| Use cases | [App types, business applications and modes](../architecture/APP-TYPES-USE-CASES.md) - the model and the boundaries, including what each layer must never do |

## Context

Creation assigns a business application only when a platform administrator has saved a default app
mode, and `DEFAULT_NEW_ORG_DEFAULTS` shipped `defaultAppMode: null`. The seed's assignment
(`seedGeneralBusinessAssignment`) targets one hard-coded organisation code, `preview-org`.

On 18 December 2026 that combination left production with no organisation carrying any assignment:
the platform admin API that assigns is not deployed, the seed reported `skipped` in that evening's
deploy run ("no organization with code preview-org"), and the creation default was empty. The
General Business application itself exists there and is complete - 5 modes, 15 sections, 44 modules
- assigned to nobody. A new organisation therefore opened with no modes and no mode switcher: the
shell was there and there was nothing to switch between.

## Decision as reported

A new organisation starts on **General Business**, by default, with nothing configured. This is the
behaviour #1785 directs; the owner sequence behind it is reported, not a settled decision record
(see Record), and anything new that would rest on that account alone is provisional until a decision
record exists.

1. `DEFAULT_NEW_ORG_DEFAULTS` names the application, not a mode: `defaultApplicationKey` is
   `general-business` (the application's stable key, `BA_GENERAL_BUSINESS_KEY`). The application is
   data; its own composition decides which modes it carries and which of them is the default, so a
   new organisation follows the application's identity rather than a mode string that can drift from
   it.
2. `assignDefaultAppMode` assigns that application's published version when no admin has saved a
   mode. A saved default app mode still wins, exactly as before.
3. **An assignment grants nothing.** It decides what appears, never what is entitled (owner's rule,
   5 December 2026). No entitlement row is written and no module is granted; the plan is the only
   thing that grants.
4. **It is idempotent.** Assigning the same (organisation, application) again returns the existing
   row rather than writing a second one, so a repeated creation pass or a backfill that got there
   first cannot double-assign.
5. The saved document may omit `defaultApplicationKey`; absence means "no opinion" and resolves to
   the shipped default, while an explicit `null` means none. A row saved before the field existed
   therefore keeps its saved plan and mode.

## Consequences

- A brand-new organisation created with nothing configured comes up on the default plan, with
  General Business as its mode and the switcher in the navbar (#1785).
- The platform admin screen does not expose `defaultApplicationKey` yet. The shipped default is what
  a fresh environment gets; a saved mode overrides it; an opt-out is expressible in the API today
  and is a screen change later.
- Existing organisations are unchanged by this change. Bringing them onto General Business is the
  dry-run-first backfill recorded as BA-OPEN-4 in
  [DECISIONS-OPEN.md](../modules/business-applications/DECISIONS-OPEN.md), and it still needs the
  platform admin API deployed and an explicit production go.

## The model this sits in

The owner's structure, as reported on 18 December 2026: an **app type** is the category (ERP,
GYM, Dental); a **business application** sits inside a type, holds modes, sections and widgets, and
is the versioned, assignable thing an organisation is given; a **mode** lists the modules it surfaces
and never grants them. So the schema is type -> applications -> modes.

Two consequences: the type constrains which applications an organisation may be given, so the admin
offers only applications of that organisation's type; and the type grants nothing - the plan grants
modules and the application only decides what appears.

## Record

The 18 December 2026 sequence is **reported, not a primary record**: the repository holds no message
of the owner's own for it, so read this as reported rather than as a settled owner decision - the
same framing as the canonical page and the use-cases page merged in #1801. Anything new that would
rest on this account alone is provisional until a decision record exists. The sequence is recorded
because the argument is part of the account:

1. **20:56 EET** - reported to have confirmed General Business as the default for a new organisation.
2. **20:58 EET** - asked how app types and business applications relate, he was given the two-layer
   answer: a type holds applications, an application holds modes.
3. **21:12 EET** - reported to have objected that the middle layer is redundant, and the lane was
   frozen while the model was briefly rewritten as type -> modes -> modules.
4. **21:13 EET** - reported to have confirmed the two-layer model stands. The middle layer stays.

The wording here is the implementation record; the owner posts his own decisions through avuny.
