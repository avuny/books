# PROGRESS — Numeric Calculator Field

| | |
|---|---|
| Spec | [SPEC.md](./SPEC.md) v1.0 · 2026-12-14 |
| Implementation plan | [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) |
| Test plan | [TEST-PLAN.md](./TEST-PLAN.md) |
| Tracking issue | [#1519](https://github.com/avuny/books/issues/1519) |
| Last updated | 2026-12-14 |
| Overall status | P1–P3 implemented, awaiting review; P4–P6 not started |
| Current phase | P3 — React Hook Form adapter submitted for review |

## How to use this file

The current state below is based on source and documentation inspected on the `dev` branch. A documented component/API is not an implemented component. Update this file with each implementation PR, exact test evidence, decisions and the first next action. Never mark a task Done because a PR is merely open.

## Next action

> Review the P1–P3 implementation PR for #1519 and record it on the exact head. The owner still owes a ruling on SPEC §8 (rounding rule, ASCII/LTR expression syntax, percentage exclusion); the implementation carries the proposed values as named constants, so a different ruling changes a constant and its test expectations rather than the design. P4 (inventory-adjustment pilot) follows as a separate PR after this one is recorded.

## Verified repository baseline

Audit target: `dev` at `c3da346b08968a4c421c8b7d9ccb5ad41a6c3f08` (2026-12-14).

| Area | Verified state | Evidence |
|---|---|---|
| Form input | Implemented | `packages/ui/src/blocks/form/fields/input-field.tsx` uses Controller and Field primitives |
| Input adornment | Implemented | `packages/ui/src/components/input-group.tsx` exports InputGroup, InputGroupAddon, InputGroupButton and InputGroupInput |
| Popover | Implemented | `packages/ui/src/components/popover.tsx`; DatePickerField demonstrates existing popover composition |
| Button/Input | Implemented | `packages/ui/src/components/button.tsx` and `input.tsx` |
| Calculator block | Not found in inspected `packages/ui/src/blocks` | No shared calculator panel or calculator form field in inspected UI package |
| Tax calculator | Separate domain implementation | `packages/contracts/src/tax`; tax pure calculator was introduced by PR #556 and is not a generic input calculator |
| Numeric field examples | Implemented | `item-module/forms/item-fields.tsx` has a numeric shelf-life input; inventory-adjustment create/update forms have numeric counted-quantity inputs |
| Decimal-string field examples | Implemented | Sales order and purchasing feature forms use text inputs for some numeric values; feature-specific money-input helpers exist |
| Form architecture | Documented | `docs/FORMS.md` and `apps/web/AGENTS.md` define pure form views and translated copy from containers |
| Shared component docs convention | Previously not explicit | `docs/ui` held UI evidence folders; `docs/FEATURE-TRACKING.md` did not define a UI-kit-specific document home |

This audit is not a complete inventory of every numeric-semantic field in the repository. P5-01 must produce that inventory before broad adoption.

## Status board

| Phase | Outcome | Status |
|---|---|---|
| P0 | Repository audit and docs baseline | Documentation merged — #1520 |
| P1 | Decimal expression evaluator | Implemented — 25 unit tests green |
| P2 | Reusable Calculator panel | Implemented — 14 component tests green |
| P3 | React Hook Form CalculatorField | Implemented — 11 integration tests green |
| P4 | Representative form migration | Not started |
| P5 | Numeric-field audit and wider adoption | Not started |
| P6 | Full visual/accessibility verification | Not started |

## Task log

| Task | Description | Status | Evidence / reference |
|---|---|---|---|
| P0-01 | Inspect docs, instructions, UI primitives, form wrappers, current numeric fields and calculator code | Done | Source inspection on dev c3da346b; paths in IMPLEMENTATION-PLAN.md |
| P0-02 | Author user/developer SPEC, implementation plan, progress and test plan | Done | All four documents committed in the documentation PR for #1519 |
| P0-03 | Define docs/ui convention and link docs index | Done | docs/ui/README.md, docs/README.md and docs/FEATURE-TRACKING.md committed in the documentation PR for #1519 |
| P1-01 | Tokenizer/parser | Not started | No implementation |
| P1-02 | Decimal-safe arithmetic | Not started | No implementation |
| P1-03 | Bounded input and typed errors | Not started | No implementation |
| P2-01 | Calculator panel and copy contract | Not started | No implementation |
| P2-02 | Keyboard and error behavior | Not started | No implementation |
| P2-03 | Calculator block exports | Not started | No implementation |
| P3-01 | CalculatorField wrapper | Not started | No implementation |
| P3-02 | Apply/cancel/focus/form-submit behavior | Not started | No implementation |
| P3-03 | Form barrel exports | Not started | No implementation |
| P4-01 | Inventory adjustment quantity migration | Not started | No implementation |
| P4-02 | Item shelf-life migration review/adoption | Not started | No implementation |
| P5-01 | Full numeric field inventory | Not started | Not yet performed |
| P5-02 | Wider form migrations | Not started | Not started |
| P5-03 | Deferred refactor tracking | Not started | Not started |
| P6-01 | EN/AR, RTL, theme, viewport visual review | Not started | No captures |
| P6-02 | Full tests/typecheck/lint/e2e | Not started | Not run |
| P6-03 | Final docs synchronization | Not started | Not started |

## Existing-field migration inventory

The entries below are initial examples verified during the baseline audit, not a complete field census.

| Candidate | Current source | Current behavior | Proposed action | Status |
|---|---|---|---|---|
| Inventory adjustment counted quantity | `apps/web/src/features/inventory-adjustment-module/forms/create-inventory-adjustment-form.tsx` and `update-inventory-adjustment-form.tsx` | InputField with type=number | Pilot CalculatorField; preserve decimal string and form schema | Planned |
| Item default shelf-life value | `apps/web/src/features/item-module/forms/item-fields.tsx` | InputField with type=number; schema coerces to a positive integer | Review whether calculator improves this integer-only field, then opt in without changing coercion | Planned |
| Sales order quantity/price/discount/tax-rate fields | `apps/web/src/features/sales-order-module/forms/create-sales-order.tsx` | Numeric-semantic fields include text inputs; money payload conversion is feature-owned | Audit suitability and precision before adoption | To audit |
| Purchase order and assembly monetary inputs | `apps/web/src/features/purchase-order-module` and `apps/web/src/features/assembly-cost-type-module` | Feature-owned money-input parsing/conversion helpers | Audit separately; do not move helpers into packages/ui | To audit |

## Decision log

| ID | Proposed decision | Status | Owner response |
|---|---|---|---|
| CALC-D1 | Default division to 12 fractional digits and half-up rounding, ties away from zero; allow explicit maxFractionDigits | Pending owner review | — |
| CALC-D2 | Use ASCII digits and dot decimal syntax; render expression/result LTR in both locales | Pending owner review | — |
| CALC-D3 | Exclude percentage key from V1 | Pending owner review | — |
| CALC-D4 | Never guess comma/grouping semantics for the starting value | Pending owner review | — |

## Refactor log

### Planned one-time adoption

Existing forms must opt in once by replacing an appropriate InputField with CalculatorField. After adoption, calculator layout, keypad, parser and icon changes remain in `packages/ui`. Do not mass-replace all InputField components.

### Deferred refactors — separate scope

- DFR-01: Evaluate duplicated money-input helpers under Sales, Purchasing and Assembly. This is not part of the calculator and must remain a separately scoped proposal with feature-owner tests.
- DFR-02: Evaluate whether InputField should gain a generic trailing-adornment API only if another independent use case appears. CalculatorField can use InputGroup directly; do not complicate InputField pre-emptively.

## Deviations

None. Any change to the V1 grammar, decimal result contract, form ownership or field migration boundary must be recorded here and in SPEC.md before implementation diverges.

## Verification log

| Date | Scope | Evidence / command | Result |
|---|---|---|---|
| 2026-12-14 | Repository state | GitHub dev branch metadata | Verified head c3da346b08968a4c421c8b7d9ccb5ad41a6c3f08 |
| 2026-12-14 | Shared UI primitives | Inspected InputField, DatePickerField, InputGroup, Popover, Button and Input source | Verified reusable foundation; no calculator field found in inspected UI package |
| 2026-12-14 | Existing calculator work | Searched issues, PRs and branches; inspected tax calculator reference PR #556 | No matching open UI calculator issue/branch identified; tax calculator is separate |
| 2026-12-14 | Numeric form examples | Inspected item and inventory adjustment forms and schemas; inspected sales order numeric-string usage | Initial examples recorded; full field audit remains P5-01 |
| 2026-12-14 | Documentation review | Reviewed Markdown structure, cross-links and issue references in the documentation bundle | Docs-only change; application tests were not run or claimed |

## Implementation evidence

Commands run from the repository root on this branch:

```sh
pnpm --filter @workspace/ui test        # 19 files, 148 tests passed
pnpm --filter @workspace/ui typecheck   # passed
npx eslint src/blocks/calculator src/blocks/form/fields/calculator-field.tsx   # 0 errors
```

The evaluator suite is `packages/ui/src/blocks/calculator/lib/evaluate-expression.test.ts` (25 tests), the panel suite `packages/ui/src/blocks/calculator/calculator.test.tsx` (14), and the form adapter suite `packages/ui/src/blocks/form/fields/calculator-field.test.tsx` (11). `packages/ui` lint is red on `dev` before this change (34 errors in unrelated files, e.g. the same `no-explicit-any` pattern in `input-field.tsx`); this change adds none.

Not yet done: P4 pilot migration, P5 field audit, P6 visual capture in EN/AR and light/dark. No API, contract, database, migration or tax-calculator file is touched.
