# Primary hover evidence (#731)

Screenshots of the primary button treatment, resting and hovered, captured by the
Playwright spec `apps/web/e2e/specs/primary-hover.e2e.ts` during CI.

- Source run: **47553186971** (Web e2e), head **043c18aa**
- Replaces the earlier single-context set (`sign-in` only) captured in run 47506227538.
- The spec asserts the computed `background-color` of the button before and after
  `hover()`, so a capture only lands here if the hover state really changed.

## Naming

```
<context>-<locale>-<theme>-<viewport>-<state>.png
```

- context: `sign-in`, `sign-up`, `organization-create`, `user-settings`,
  `party-create-dialog`, `attendance-clock-in`, `assembly-cost-type`
- locale: `en`, `ar`
- theme: `light`, `dark`
- viewport: `desktop` (1440x900), `mobile` (390x844)
- state: `resting`, `hover`, `page` (full page, for placement context)

`sheet-en.png` and `sheet-ar.png` stack every context for one locale, resting above
hover, one column per locale/theme/viewport variant.

## Coverage

| Context             | en light | en dark | ar light | ar dark | desktop | mobile | resting | hover |
| ------------------- | -------- | ------- | -------- | ------- | ------- | ------ | ------- | ----- |
| sign-in             | yes      | yes     | yes      | yes     | yes     | yes    | yes     | yes   |
| sign-up             | yes      | yes     | yes      | yes     | yes     | yes    | yes     | yes   |
| organization-create | yes      | yes     | yes      | yes     | yes     | yes    | yes     | yes   |
| user-settings       | yes      | yes     | yes      | yes     | yes     | yes    | yes     | yes   |
| party-create-dialog | yes      | yes     | yes      | yes     | yes     | yes    | yes     | yes   |
| attendance-clock-in | yes      | yes     | yes      | yes     | yes     | yes    | yes     | yes   |
| assembly-cost-type  | yes      | yes     | yes      | yes     | yes     | yes    | yes     | yes   |

168 images: 7 contexts x 2 locales x 2 themes x 2 viewports x 3 states.

## Not captured

**Inventory adjustment confirmation** (the confirm dialog that posts a stock
adjustment with quantity differences). The e2e fixtures have no path to an
adjustment that has quantity differences, so the dialog cannot be reached in this
suite. The spec carries it as a named, skipped test rather than dropping it
silently:

```
inventory adjustment confirmation, resting and hovered [NOT CAPTURED]
```

with `test.skip(true, ...)` and the fixture reason. This is a documented capture
gap, not a passing test.

## Contrast

Token `--primary-hover` is a solid colour in `:root` and `.dark`
(`packages/ui/src/styles/globals.css`), replacing `bg-primary/80`, which blended
the primary over the page background.

| Theme | Resting | Old hover (`/80`) | New hover |
| ----- | ------- | ----------------- | --------- |
| light | 6.22:1  | 4.04:1 (fails AA) | 7.10:1    |
| dark  | 5.19:1  | n/a               | 5.92:1    |

Figures are computed against the theme's own foreground. Against pure white the
same tokens read 6.38:1 / 7.30:1 (light) and 5.35:1 / 6.08:1 (dark).
`packages/ui/src/styles/primary-hover-contrast.test.ts` guards these values from
the real token definitions.
