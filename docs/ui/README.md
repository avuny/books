# Shared UI capabilities

This area documents reusable UI-kit capabilities and their user-visible behavior. It is separate from product/domain module documentation.

## What belongs here

Use a folder under this directory when a capability is owned by the shared UI package, is consumed by multiple forms or product areas, and does not own business data or domain policy.

A planned or implemented capability should keep its authoritative documents together:

- `README.md` — short entry point and reading order.
- `SPEC.md` — user experience, behavior, component boundaries and acceptance criteria.
- `IMPLEMENTATION-PLAN.md` — implementation phases, dependencies, migration/refactoring plan and gates.
- `PROGRESS.md` — evidence-based implementation state, decisions, verification and next action.
- `TEST-PLAN.md` — acceptance criteria mapped to named tests and visual/a11y verification.

Keep screenshots, recordings or other inspected visual evidence in the same capability folder when relevant.

## Registry and ownership rules

- Shared UI capabilities are not product modules. Do not add them to `docs/features/REGISTRY.md`.
- Keep reusable presentation and form-adapter code in `packages/ui`. Product features supply translated copy and business-specific props; they do not fork the shared component.
- Do not move domain calculations, validation policy, money conversion or persisted business rules into the UI package merely because a calculator or input component displays the result.
- If the capability later acquires domain-owned data or business rules, document that domain in `docs/modules/` and link back to the shared UI component instead of making `docs/ui/` the domain authority.

## Current capability plans

- [Numeric calculator field](./numeric-calculator/README.md) — reusable calculator panel and React Hook Form field wrapper for numeric inputs.
