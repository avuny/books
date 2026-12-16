# Test Plan — Numeric Calculator Field

| | |
|---|---|
| Specification | [SPEC.md](./SPEC.md) v1.0 |
| Implementation plan | [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) |
| Progress | [PROGRESS.md](./PROGRESS.md) |
| Status | P1–P3 implemented and green; P4–P6 planned |

Test implementation belongs primarily in `packages/ui`. Feature-specific end-to-end coverage belongs in the consuming feature/app. Existing form schemas and payload builders remain the source of truth for domain validation.

## 1. Acceptance criteria to tests

| SPEC AC | Layer | Planned test file / test name | Phase |
|---|---|---|---|
| AC-01, AC-02 | CalculatorField component | `calculator-field.test.tsx` — renders trailing trigger; opens the matching field popover | P3 |
| AC-03 | Calculator component | `calculator.test.tsx` — initializes from valid current value; invalid formatted initial value is not silently normalized | P2 |
| AC-04 | Calculator component + parser | `calculator.test.tsx` — keypad and keyboard update expression and live preview | P1/P2 |
| AC-05 | Evaluator unit | `evaluate-expression.test.ts` — respects precedence, parentheses, unary signs and exact decimal arithmetic | P1 |
| AC-06 | Evaluator + component | `evaluate-expression.test.ts` — rejects divide by zero, malformed and oversized expressions; Apply stays disabled | P1/P2 |
| AC-07 | RHF integration | `calculator-field.test.tsx` — Apply writes result to the correct registered field and closes | P3 |
| AC-08 | RHF integration | `calculator-field.test.tsx` — Cancel, Escape and outside dismissal do not change the field | P3 |
| AC-09 | RHF integration | `calculator-field.test.tsx` — disabled/read-only field cannot open or apply calculator | P3 |
| AC-10 | RHF integration | `calculator-field.test.tsx` — label, required mark, placeholder, description and validation error remain visible | P3 |
| AC-11 | Accessibility/form integration | `calculator.test.tsx` and `calculator-field.test.tsx` — keyboard focus, focus return, accessible labels and no accidental form submit | P2/P3 |
| AC-12 | E2E / visual | `apps/web/e2e/specs/numeric-calculator-field.e2e.ts` — EN/AR, RTL/LTR, light/dark, mobile/desktop | P6 |
| AC-13 | Regression | Existing InputField package tests and migrated feature regression suites remain green | P4 |
| AC-14 | Architecture/package | Typecheck/build consumer test — feature imports CalculatorField from shared form block and contains no calculator implementation | P3/P4 |

## 2. Evaluator unit matrix

The following are required categories. Test names should be adapted to actual test conventions but retain clear behavioral intent.

### Grammar and precedence

- Addition and subtraction.
- Multiplication and division.
- Multiplication/division precedence over addition/subtraction.
- Left associativity for same-precedence operations.
- Nested parentheses.
- Unary plus and minus, including negative operands and negative results.
- Decimal literals with leading or trailing decimal point where grammar allows.
- Complete input consumption; reject trailing operators, adjacent operands and unmatched parentheses.

### Decimal correctness

- Exact addition/subtraction with differing scales.
- Exact multiplication and normalization of trailing zeros.
- Exact finite division.
- Repeating division rounded to configured maxFractionDigits.
- Half-up tie behavior, including negative results.
- Zero normalization: -0 becomes 0.
- Output contains no exponent notation or grouping separators.
- Results preserve a plain decimal string and do not pass through binary floating-point arithmetic.

### Errors and bounds

- Division by zero.
- Empty expression.
- Invalid characters, unsupported operators and malformed decimal tokens.
- Unmatched parentheses and missing operands.
- Expression length above configured bound.
- Numeric literal longer than configured bound.
- No input path can invoke eval, Function or dynamic code execution.
- Error result is typed and stable; translated copy is supplied by the UI consumer.

## 3. Calculator component behavior

- Current valid value is shown as the initial expression.
- Clear resets the expression; backspace removes the last expression character.
- Keypad appends the expected digit/operator.
- Live preview updates when the expression is valid.
- Invalid expression shows the correct supplied message and disables Apply.
- Division by zero shows its supplied message and cannot be applied.
- Apply emits exactly one canonical decimal string.
- Cancel emits no value.
- Enter applies only when valid; Escape cancels.
- Key events do not bubble into the surrounding form as a submit action.
- All keypad actions are buttons with type=button and accessible labels.
- Arabic labels do not reorder the LTR numeric expression surface.

## 4. CalculatorField / React Hook Form integration

Use a real `useForm` test harness, not only a mocked Controller.

- Field value is unchanged when the calculator opens.
- Editing the calculator expression does not update the form before Apply.
- Apply updates only the bound name, not neighboring fields or another line in a dynamic field array.
- Apply triggers the normal field change/blur path and closes the popover.
- Cancel, outside dismissal and Escape preserve the pre-calculator field value.
- Manual typing remains possible and updates the form normally.
- Required marker, placeholder, description and FieldError remain intact.
- Disabled/read-only state disables the input and calculator trigger.
- The input ref and focus behavior remain functional.
- A keypad button click cannot submit the outer form.
- A valid arithmetic result that violates the field schema still produces the existing schema validation error.
- Dynamic field-array instances use the correct field path and do not cross-write values.

## 5. Feature regression / adoption matrix

### Inventory adjustment

For create and update forms:

- A counted-quantity expression applies to the correct line.
- Cancel preserves the typed value.
- Multiple line items cannot overwrite each other's quantity.
- Existing decimal quantity validation, line calculations and submit payload remain unchanged.
- Disabled/pending state prevents calculator use.
- Existing item, unit, location and batch behavior remains unchanged.

### Item form

If the shelf-life field is migrated:

- Calculator result is coerced and validated by the existing schema.
- Integer-only and positive-value rules remain effective.
- Create/update behavior and paired shelf-life unit validation remain unchanged.

### Other numeric fields

For sales order, purchase order, assembly and any further adoption:

- Preserve string-valued form state.
- Preserve existing currency exponent, minor-unit conversion, quantity/unit conversion and payload builders.
- Test each field group with its owning feature suite.
- Do not change money-input helpers as a side effect of calculator integration.

## 6. Locale, layout, accessibility and visual verification

Capture and inspect the calculator in:

- English / LTR, light and dark.
- Arabic / RTL, light and dark.
- Desktop and phone-sized viewports.

Verify:

- Icon remains at the logical input end in both directions.
- Popover is not clipped by the form/dialog and remains anchored to the intended input.
- Calculator width and keypad targets work on narrow screens.
- Expression and result remain readable and LTR in Arabic.
- Accessible names and focus announcement describe the calculator and actions.
- Tab order is predictable; focus returns to the input on close.
- Escape, Enter, outside dismiss and pointer interaction behave consistently.
- Disabled and validation-error styling uses semantic tokens and theme correctly.
- No hard-coded user-facing strings exist in the shared UI package.

Follow the repository's existing UI screenshot policy: inspect generated captures, do not treat their existence as proof of acceptable rendering.

## 7. Required verification commands

Run from the repository root during implementation:

```sh
pnpm --filter @workspace/ui test
pnpm --filter @workspace/ui typecheck
pnpm --filter @workspace/ui lint
pnpm --filter @avuny/books-web typecheck
pnpm --filter @avuny/books-web e2e
pnpm typecheck
pnpm lint
```

Use focused test-name filters while developing, then run the full required suites before closing the owning implementation issue. If a test requires Docker or the dedicated test DB, follow `docs/TESTING.md`; do not claim it passed when it was not run.

## 8. Final checklist

- [ ] Parser grammar, precision, bounds and error cases covered.
- [ ] Calculator UI tests cover keypad, keyboard, preview, Apply and Cancel.
- [ ] React Hook Form integration tests use real form state and dynamic field names.
- [ ] No accidental form submission; focus and accessible labels verified.
- [ ] Existing feature schema/payload regression tests remain green.
- [ ] EN/AR, RTL/LTR, light/dark and desktop/mobile visual evidence inspected.
- [ ] UI package tests, typecheck and lint recorded.
- [ ] Consuming app e2e and full repository checks recorded where required.
- [ ] PROGRESS and linked issues updated with exact evidence.

## Implementation status

Implemented in this change: the evaluator matrix (§2) as `evaluate-expression.test.ts`, the panel behavior (§3) as `calculator.test.tsx`, and the form integration (§4) as `calculator-field.test.tsx` with a real `useForm` harness, including a `useFieldArray` case. §5 adoption and §6 visual evidence are not implemented yet; §6 requires captures from the reviewed head and is scheduled with P6.
