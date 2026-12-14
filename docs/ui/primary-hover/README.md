# Primary hover evidence (#731)

Screenshots of the primary button treatment, resting and hovered, captured by the
Playwright spec `apps/web/e2e/specs/primary-hover.e2e.ts` during CI.

- Source run: **47585100377** (Web e2e, shards 1-4), head **73d71ce0**
- Replaces the seven-context set captured in run 47553186971 at `043c18aa`. That set
  substituted `assembly-cost-type` for the inventory adjustment confirmation; both are here now.
- The spec asserts the computed `background-color` of the button before and after
  `hover()`, so a capture only lands here if the hover state really changed.

## Naming

```
<context>-<locale>-<theme>-<viewport>-<state>.png
```

- context: `sign-in`, `sign-up`, `organization-create`, `user-settings`,
  `party-create-dialog`, `attendance-clock-in`, `assembly-cost-type`,
  `inventory-adjustment-confirm`
- locale: `en`, `ar`
- theme: `light`, `dark`
- viewport: `desktop` (1440x900), `mobile` (390x844)
- state: `resting`, `hover`, `page` (full page, for placement context)

`sheet-en.png` and `sheet-ar.png` stack every context for one locale, resting above
hover, one column per theme/viewport variant.

## Coverage

| Context                      | en light | en dark | ar light | ar dark | desktop | mobile | resting | hover |
| ---------------------------- | -------- | ------- | -------- | ------- | ------- | ------ | ------- | ----- |
| sign-in                      | yes      | yes     | yes      | yes     | yes     | yes    | yes     | yes   |
| sign-up                      | yes      | yes     | yes      | yes     | yes     | yes    | yes     | yes   |
| organization-create          | yes      | yes     | yes      | yes     | yes     | yes    | yes     | yes   |
| user-settings                | yes      | yes     | yes     | yes     | yes     | yes    | yes     | yes   |
| party-create-dialog          | yes      | yes     | yes     | yes     | yes     | yes    | yes     | yes   |
| attendance-clock-in          | yes      | yes     | yes     | yes     | yes     | yes    | yes     | yes   |
| assembly-cost-type           | yes      | yes     | yes      | yes     | yes     | yes    | yes     | yes   |
| inventory-adjustment-confirm | yes      | yes     | yes      | yes     | yes     | yes    | yes     | yes   |

192 images: 8 contexts x 2 locales x 2 themes x 2 viewports x 3 states.

## Two notes a reviewer should not have to work out

**The inventory adjustment context.** Confirming an adjustment needs one that already carries
quantity differences, so the spec seeds the whole chain through the real API
(`apps/web/e2e/support/inventory-adjustment.ts`): a unit, a category, a warehouse with a
stockable bin and an item with 50 on hand, then a draft adjustment that counts 45. The button
captured here is the primary `Confirm` action on the adjustment details page, which opens the
confirmation.

**The dialog's own action is not primary.** `ConfirmDialog` defaults to `destructive`, and the
inventory adjustment call site does not override it, so the button inside the dialog is the
destructive treatment, not the primary one. It is not captured in this set: that treatment is
the subject of #843, and mixing it in here would make the set look like it covers a hover that
it does not.

## Stability against the previous set

The seven contexts that existed before were re-captured on the rebased head and compared image
by image: 168 of 168 are pixel-identical to the committed set (113 byte-identical, 55 differing
only in PNG encoding). The rebase moved no pixels, so nothing in this set is a silent UI change
riding along with the token.
