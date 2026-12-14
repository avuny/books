# Reusable numeric calculator field

**Status:** Proposed — owner review required. This document specifies a shared UI capability; it does not claim that implementation exists.

## 1. Goal

Allow a user to open a simple calculator from a numeric form input, calculate an expression, and explicitly apply the result to that same input. The field remains editable. The calculator must be reusable across forms and must not introduce business or domain calculation rules into the shared UI package.

## 2. User experience

- A calculator icon is placed beside the input at its logical trailing edge. Activating it opens a popover anchored to that field.
- The calculator starts with the current field value only when that value is a valid plain decimal. Do not silently parse currency-formatted, grouped, localized or otherwise ambiguous text. The user can clear or replace the expression.
- The panel supports digits, decimal point, addition, subtraction, multiplication, division, parentheses, unary signs, clear and backspace. It displays the expression and a live result preview when the expression is valid.
- The user must press **Apply/OK** to write the result to the form field. Merely editing an expression never changes form state.
- Cancel, Escape, outside dismissal and closing without Apply do not change the field. Closing restores focus to the input.
- Invalid expressions and division by zero cannot be applied. The field's existing schema remains responsible for integer, sign, precision, range and domain constraints.
- Manual typing remains available. Disabled and read-only fields cannot open or apply the calculator.
- Keypad controls are non-submit buttons. Keyboard Enter applies only a valid expression; Escape cancels. Calculator keyboard handling must not trigger the surrounding form's submit handler.

## 3. Arithmetic contract

V1 supports decimal arithmetic with `+`, `-`, `*`, `/`, parentheses and unary `+`/`-`. Multiplication and division precede addition and subtraction; operators of equal precedence are left-associative. Percentage, memory keys, currency conversion, unit conversion and tax/business calculations are out of scope.

Implement a bounded tokenizer and parser. Never use `eval`, `Function`, dynamic code execution or binary floating-point arithmetic as the authoritative result path. Use decimal coefficients/scales (for example BigInt-backed arithmetic), reject malformed/overlong inputs and return typed errors.

**Proposed rounding decision (owner approval required):** repeating division defaults to 12 fractional digits, rounded half-up with ties away from zero. Allow an explicit `maxFractionDigits` override. Normalize negative zero to `0`; serialize a canonical plain decimal string without grouping or exponent notation. No currency precision is inferred by the calculator.

## 4. Component architecture

Implement in `packages/ui` (`@workspace/ui`) as two public building blocks:

### `Calculator`

A standalone, form-independent calculator panel. It owns expression editing, keypad/keyboard handling, preview, parsing and validation display. It accepts initial expression, translated copy, optional arithmetic configuration and callbacks for Apply/Cancel. It must not import React Hook Form, feature modules, contracts, API clients, locale files or business calculation code.

Suggested files:
- `packages/ui/src/blocks/calculator/calculator.tsx`
- `packages/ui/src/blocks/calculator/lib/evaluate-expression.ts`
- co-located unit/component tests and `index.ts`

### `CalculatorField`

A React Hook Form adapter exported from `@workspace/ui/blocks/form`. It owns exactly one `Controller` for the field and composes the existing `Field`, `InputGroup`, `InputGroupInput`, `InputGroupButton`, `Popover` and `Calculator` primitives. It preserves the existing label, description, required state, disabled/read-only handling, input ref, errors and normal validation path.

Suggested files:
- `packages/ui/src/blocks/form/fields/calculator-field.tsx`
- co-located RHF integration tests
- export via `packages/ui/src/blocks/form/fields/index.ts` and `packages/ui/src/blocks/form/index.tsx`

Do not nest the existing `InputField` inside `CalculatorField`: that would create duplicate Controller ownership, and its current action slot does not place the calculator affordance beside the input. Keep `InputField` backward-compatible; the wrapper composes lower-level shared primitives directly.

Illustrative consumer API (final prop naming follows local form conventions):

```tsx
<CalculatorField
  control={form.control}
  name="quantity"
  label={copy.quantity}
  description={copy.quantityDescription}
  calculatorCopy={copy.calculator}
/>
```

The consuming feature/container supplies translated copy in English and Arabic. Do not hard-code user-facing strings or put app locale dependencies in `packages/ui`.

## 5. Localization, RTL and accessibility

- The trigger sits at the logical end of the input in both LTR and RTL layouts.
- Keep expression and result text LTR with ASCII digits and decimal point in V1, including inside Arabic UI. The surrounding form and panel layout follow locale direction.
- All icon-only actions have accessible names; controls are keyboard reachable and use semantic focus/disabled/error states.
- The popover remains anchored and usable on narrow viewports; it must not be clipped by the form or dialog.
- Use semantic theme tokens and preserve light/dark mode contrast.

## 6. Adoption boundaries

First candidate is the inventory-adjustment counted-quantity field in create/update forms. Item shelf-life is a possible second candidate only after confirming UX and integer coercion. Do not mass-replace all `InputField` uses. Sales/purchase prices and other monetary fields need a separate field-by-field audit because their existing string, currency-exponent and minor-unit conversions are feature-owned.

A future visual, keypad or parser refactor should be confined to `packages/ui`; forms should not need to be edited again after a field has adopted `CalculatorField`. The initial adoption itself necessarily replaces the selected field component once.

## 7. Acceptance criteria

1. Calculator can be reused without a form; CalculatorField can be used from the shared form barrel.
2. The current value seeds a valid expression; invalid or formatted values are not silently reinterpreted.
3. Expression editing changes no form value until Apply.
4. Apply writes one canonical decimal string to the selected RHF field only and triggers the normal validation path.
5. Cancel, Escape and outside dismissal leave form state unchanged; focus returns to the input.
6. Invalid expressions, divide-by-zero, excessive input and read-only/disabled state are safe.
7. Existing labels, descriptions, required marks, errors, manual typing and form submission continue to work.
8. English/Arabic, RTL/LTR, light/dark and desktop/mobile layouts are tested.
9. The evaluator does not use `eval`, `Function` or floating-point arithmetic for authoritative results.

## 8. Open decisions

The owner should explicitly accept or change the proposed rounding rule, ASCII decimal syntax/LTR expression behavior and exclusion of percentage before implementation issues are assigned. No implementation should infer these proposals to be approved decisions.
