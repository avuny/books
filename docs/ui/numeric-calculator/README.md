# Numeric calculator field

**Status:** Proposed; implementation not started.

A shared UI-kit capability for opening a basic calculator from a numeric input and applying the calculated decimal result back to that field.

## Reading order

1. [SPEC.md](./SPEC.md) — user interaction and developer-facing component contract.
2. [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) — source paths, phase order, dependencies and existing-form adoption.
3. [PROGRESS.md](./PROGRESS.md) — verified baseline, current status and next action.
4. [TEST-PLAN.md](./TEST-PLAN.md) — required test coverage and visual/accessibility evidence.

Tracking issue: [#1519](https://github.com/avuny/books/issues/1519). This is a shared UI capability, not a business module; it is intentionally absent from the product feature registry.

## Intended public API

- `Calculator` — reusable, form-independent calculator panel.
- `CalculatorField` — React Hook Form field that composes the existing input primitives with a calculator trigger and panel.

The implementation is planned under `packages/ui`. No calculator UI or existing-form migration is included in the documentation baseline.
