# Implementation plan — numeric calculator field

**Status:** Planning only. No UI or form implementation is included in this documentation change.

## Architecture decisions

- Shared implementation belongs in `packages/ui` (`@workspace/ui`).
- Build a standalone `Calculator` panel and a separate `CalculatorField` RHF adapter.
- The adapter owns one Controller and composes existing shared primitives. Do not wrap `InputField` and create nested Controller state.
- Keep `InputField` API and existing consumers unchanged. Consumers opt into `CalculatorField` field by field.
- Consumer containers supply English/Arabic copy. No domain calculation, money conversion, schema or API changes.
- First migration candidate: inventory adjustment counted quantity; item shelf-life is optional after UX review. Broad adoption is a separate audit.

## Phases and task IDs

| Phase | Task | Deliverable | Gate |
|---|---|---|---|
| P0 — Baseline | P0-01 Repository audit | Verified form primitives, source paths and numeric-field examples | No unverified source claims |
| P0 — Baseline | P0-02 Documentation | SPEC, plan, progress, test plan and docs links | Independent docs review |
| P1 — Evaluator | P1-01 Parser | Bounded tokenizer and precedence-aware parser | Grammar and full-input tests pass |
| P1 — Evaluator | P1-02 Decimal arithmetic | BigInt-backed exact decimal operations and canonical serialization | Precision, rounding and negative-zero tests pass |
| P1 — Evaluator | P1-03 Error and resource bounds | Typed parse/evaluation errors and expression/literal limits | Fuzz/boundary tests pass |
| P2 — Calculator | P2-01 Panel | Standalone keypad, expression, preview and Apply/Cancel callbacks | Component tests pass |
| P2 — Calculator | P2-02 Keyboard and accessibility | Keyboard behavior, focus handling and accessible labels | Keyboard/a11y tests pass |
| P2 — Calculator | P2-03 Public export | Export from calculator block barrel | Package import/typecheck passes |
| P3 — Form adapter | P3-01 CalculatorField | One Controller + InputGroup + popover + Calculator | RHF integration tests pass |
| P3 — Form adapter | P3-02 Apply/cancel lifecycle | Commit only on Apply; no accidental outer form submit | Form integration tests pass |
| P3 — Form adapter | P3-03 Public export | Export through form fields and form block barrels | Consumer import builds |
| P4 — Pilot | P4-01 Inventory adjustment | Replace counted-quantity InputField in create/update forms | Existing schema and journey tests remain green |
| P4 — Optional pilot | P4-02 Item shelf-life | Adopt only if integer-only UX is confirmed | Existing coercion/validation stays unchanged |
| P5 — Audit | P5-01 Numeric-field inventory | Audit all inventory numeric-semantic fields, including type=text | Candidate matrix reviewed |
| P5 — Audit | P5-02 Other feature candidates | Assess sales/purchase/assembly fields individually | No currency or unit conversion regressions |
| P5 — Audit | P5-03 Deferred refactors | Track money-input helpers and generic InputField adornments separately | No scope creep |
| P6 — Verification | P6-01 Locale and theme evidence | EN/AR, RTL/LTR, light/dark, desktop/mobile captures | Visual inspection complete |
| P6 — Verification | P6-02 Full checks | UI tests, typecheck, lint, app E2E and relevant regressions | Exact commands/results recorded |
| P6 — Verification | P6-03 Docs closeout | Update SPEC/progress/test plan with actual outcomes | PR merged; issue evidence current |

## Proposed source layout

```text
packages/ui/src/blocks/
  calculator/
    calculator.tsx
    index.ts
    lib/evaluate-expression.ts
    lib/evaluate-expression.test.ts
    calculator.test.tsx
  form/
    fields/
      calculator-field.tsx
      calculator-field.test.tsx
      index.ts
    index.tsx
```

Follow current package naming, barrels and test conventions if the audited `dev` tree has changed before implementation.

## Dependencies and sequencing

```text
P0 documentation/review
        |
        v
P1 evaluator ----> P2 standalone Calculator
                         |
                         v
                   P3 CalculatorField
                         |
                         v
                    P4 pilot form
                         |
                         v
                  P5 audit/adoption
                         |
                         v
                  P6 full verification
```

Do not start P1 until the owner resolves the open decisions in SPEC §8. P2 depends on the evaluator contract. P3 depends on public Calculator behavior and a stable callback/copy API. P4 depends on a tested form adapter. P5 must not mass-migrate fields; each candidate gets its own suitability decision and regression coverage.

## Candidate field inventory (initial, not exhaustive)

| Candidate | Existing pattern | Plan |
|---|---|---|
| Inventory adjustment counted quantity (create/update) | Numeric input / decimal string state | First pilot; preserve existing schema |
| Item default shelf-life value | Numeric input; schema coerces positive integer | Optional after UX review |
| Sales order quantity/price/discount/tax rate | Some numeric-semantic text inputs; feature-owned calculations | Audit individually; do not bulk-convert |
| Purchase/assembly monetary inputs | Feature-specific money helpers and minor-unit conversion | Separate follow-up only |

## Issue and PR decomposition

Issue #1519 tracks this documentation baseline only. After the owner reviews the proposed arithmetic/localization/adoption decisions, create bounded implementation issues for evaluator, Calculator, CalculatorField, pilot migration, and any later audit candidates. Keep issues unassigned until the owner allocates work. Each implementation PR links its task issue, targets `dev`, updates PROGRESS and TEST-PLAN, and records exact test evidence. This documentation PR must not close #1519 until merged.

## Rollback

There is no database migration or feature flag. A pilot rollback is a component import swap back to `InputField`; no data transformation is involved. Keep the existing `InputField` implementation and API intact.
