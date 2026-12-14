# P7 assembly web UI plan

Owner direction (2026-12-03 15:16 EET): plan doc first (scope, screens, permission keys, en/ar
and RTL notes), then implementation on a new branch. The UI PR merges only with real, inspected
screenshots (en/ar, light/dark, desktop/mobile) in the PR. No waiver.

Source of truth: SPEC section 7 (UI) and section 8 (permissions). Server side is done through
P6-01 (#535 posting, #589 reverse).

## Scope

Web feature `apps/web/src/features/assembly-order-module/`, form architecture per
`docs/FORMS.md` (form, container, route), all copy through `t()` from the contracts locales.
In scope: list, create/edit form, detail with actions, item-details panels, stock-movement
labels check. Out of scope (P8): reconciliation views and reports.

## Screens

1. **List** `/assembly-orders`: number, date, output item, quantity, warehouse, total cost,
   status badge. Filters: status, date, item. Empty, loading and server-error states with the
   localized code.
2. **Create/edit form** (one page, three blocks):
   - Output: item picker (`can_assembled` only), quantity and unit, output location, optional
     BOM picker (defaults to the item's default BOM), batch number and expiry when tracked.
   - Components: grid prefilled from the BOM or empty; columns item, location, batch (auto or
     pick), quantity and unit, planned quantity, available now, per-line short-stock in red.
   - Additional costs: grid of cost type, description, quantity, rate, amount.
   - Side panel: live preview (`/preview`): material cost estimate, additional cost, estimated
     cost per unit, warnings (zero cost, uncosted stock, expiry capped). Labeled "estimate"
     until posted.
3. **Detail**: header, lines; after post the real consumptions (batch, location, cost), result
   batch and cost per unit, links to the two stock movements and the journal entry. Actions by
   status: Post (confirm dialog), Reverse (reason prompt), Cancel, Copy.
   Post confirm text: "Posting takes the components out of stock and puts the new item in. It
   cannot be edited afterwards, only reversed while the new stock is untouched."
4. **Item details**: panels "Bills of materials" (as output) and "Used in" (as component), plus
   last assembly cost.
5. **Stock movement list**: verify the direction display (consume is OUT, produce is IN); the
   PRODUCTION system location name is never shown (root AGENTS rule on virtual locations).

## Permission keys

Resource `assembly_order` (registry, section 8): `read`, `create`, `update`, `delete`, `post`,
`reverse`, `cancel`. Sidebar group `inventory`, path `/assembly-orders`, label en
"Assembly orders", ar "أوامر التجميع". Defaults (Q14): owner and admin all; inventory roles
read, create, update, post; others none. Read-only rendering for users without `post`.
The reverse route and permission exist since #589.

## en/ar and RTL notes

- Every label key exists in en and ar in the contracts locales; `sync:i18n:check` stays clean;
  no raw keys in the UI (AC16).
- Numeric inputs stay left to right inside RTL layout; check the component grid on narrow
  screens.
- Error banners use the localized server codes (short stock, closed period, output used,
  mapping missing).

## Acceptance and merge gate

- AC16 (locales match, no raw keys), AC17 (trace endpoints wired into detail: component batches
  of an output batch and back).
- Screenshots in the PR, inspected before merge: list, form (with preview), detail before and
  after post, reverse dialog; each in en and ar, light and dark, desktop and mobile widths
  (owner rule, no waiver).

## Task ids (PROGRESS.md)

- P7-01 list, form, detail, actions (AC16).
- P7-02 item details panels, trace view, stock movement labels check (AC17).
