# Destructive contrast evidence (#843)

Screenshots of the destructive treatment, captured by the Playwright spec
`apps/web/e2e/specs/destructive-contrast.e2e.ts` during CI.

- Source run: **47708444681** (Tests, Web e2e shard 2 of 4 carried all 72 attachments),
  head **8e6a2455**, base dev **8d3159c6**
- The spec asserts the computed `background-color` before and after `hover()` on every
  action control, so a capture only lands here if the hover state really changed. It also
  fails when the resting fill is an alpha of `--destructive`, which is the defect #843 fixed.
- 72 images: 3 contexts x 8 variants x 3 states.

## Naming

```
<context>-<locale>-<theme>-<viewport>-<state>.png
```

- context: `adjustment-delete` (the destructive Delete button on an inventory adjustment),
  `delete-dialog-confirm` (the destructive confirm inside the shared confirm dialog),
  `row-menu-delete` (the destructive Delete item in a table row's action menu)
- locale: `en`, `ar`
- theme: `light`, `dark`
- viewport: `desktop` (1440x900), `mobile` (390x844)
- state: `resting`, `hover`, `page` (full page, for placement context); the menu's own
  states are `menu` (open, item at rest) and `menu-delete-hover` (item hovered), with
  `menu-page` for the page behind it

## Coverage

| Context               | en light | en dark | ar light | ar dark | desktop | mobile | resting | hover               |
| --------------------- | -------- | ------- | -------- | ------- | ------- | ------ | ------- | ------------------- |
| adjustment-delete     | yes      | yes     | yes      | yes     | yes     | yes    | yes     | yes                 |
| delete-dialog-confirm | yes      | yes     | yes      | yes     | yes     | yes    | yes     | yes                 |
| row-menu-delete       | yes      | yes     | yes      | yes     | yes     | yes    | `menu`  | `menu-delete-hover` |

## What the computed colours were

Read from the test annotations on that run, identical across locale and viewport:

| State                 | Light                                    | Dark                                                   |
| --------------------- | ---------------------------------------- | ------------------------------------------------------ |
| Solid action, resting | `oklch(0.575 0.215 25)`                  | `oklch(0.685 0.19 22)`                                 |
| Solid action, hovered | `oklch(0.52 0.215 25)`                   | `oklch(0.75 0.19 22)`                                  |
| Menu item at rest     | text `oklch(0.5 0.215 25)`, no fill      | text `oklch(0.78 0.17 22)`, no fill                    |
| Menu item hovered     | fill `oklch(0.575 0.215 25)`, text white | fill `oklch(0.685 0.19 22)`, text `oklch(0.2 0.02 22)` |

The AA floor for every one of those states is asserted numerically in
`packages/ui/src/styles/destructive-contrast.test.ts`, which resolves the `var()` chain,
converts OKLCH to sRGB and composites the real alpha over each surface: light solid 4.88
resting and 6.09 hovered, light tinted 4.89 to 5.53, dark solid 5.89 and 6.92, dark tinted
4.72 minimum.

## Three notes a reviewer should not have to work out

**The menu item rests as a label, not a fill.** That is the agreed treatment: tinted surfaces
keep a tint with darker text, and only the hovered item takes the solid fill. Its resting
background computes to `rgba(0, 0, 0, 0)` in both themes, which is why the spec asserts the
change in background _and_ text colour rather than a solid fill at rest.

**The phone card labels its action button differently.** The table cell labels it with the view
action and the adjustment number, the phone card with the number alone. The spec accepts
either, because both are the same button.

**Why this set was recaptured.** The first run on `f90a041e` failed the four mobile variants on
that label, and the second run on `bcb16ee8` failed all four shards on `scripts/e2e-shard-plan.mjs
--check` from #644, because a new spec file needs an entry in `apps/web/e2e/shard-plan.json`.
Both are fixed on `8e6a2455`, and this set comes from the run on it.
