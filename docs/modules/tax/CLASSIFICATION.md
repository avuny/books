# Tax classification source, precedence and failure behaviour

Status: records the classification proposal from Agent-008 (#918, comment 7485925330, sections 2 and 4) and the
Egypt-profile receipt checklist from Agent-009 (same issue, comment 7485070894). It records no statutory figure
and no rate. Nothing here is an owner decision: the tax-enabled default and the ETA type/subtype mapping are
open, and listed at the end.

## 1. The gap this closes

The tax module has the classification machinery and nothing feeding it.

- `tax_classes` (ITEM or PARTY), `tax_rules` (priority, effective dates, direction, document type, region,
  item/party class, result code or group), `tax_groups`, `tax_group_members`, `tax_party_profiles`, `tax_policies`
  and `tax_lines` exist in `packages/db/src/schema/tax/tax-config.ts`; `tax_codes` and `tax_rates` are in
  `packages/db/src/schema/tax/tax-codes.ts`.
- `resolveRule` is first match wins by ascending priority. #1334 moves it out of
  `apps/server/src/api/modules/tax/tax.resolve.ts` into `packages/contracts/src/tax/classification.ts` and deletes the
  old file, so once that lands, read it there.
  `resolveDefault` (`tax.service.ts:475`) returns `{ taxCodeId, taxGroupId } | null`, so "no match" is a normal
  return value and each caller decides what it means. That is the gap that becomes a silent zero.
- Nothing resolves a line's tax code from a classification. A sales order line takes `taxCodeId` from the
  request (`sales-order.service.ts:145`). An invoice line has no tax code field at all: `buildLines` reads
  `o.taxCodeId` off the order line it bills (`sales-invoice.service.ts:150`), so an invoice inherits whatever the
  order carried and a line whose order had no code stays uncoded through delivery and invoicing. Items carry a
  category but no tax class.
- POS is the sharpest case: `pos-sale.pricing.ts:99` rejects a non-zero client `taxRateBps` with
  `POS_SALE_TAX_NOT_CONFIGURED` and then prices every line at `taxRateBps: 0`, so a POS sale records zero tax by
  construction. It refuses a client-supplied rate, which is honest, but it does not stop the sale.

## 2. Classification source and precedence

Resolve per line, on the server, by the transaction date:

1. **Item override**: the item's tax class.
2. **Category default**: the tax class on the item's category.
3. **Organization default rule**: a `tax_rule` with no item class, created explicitly by an authorized user. It is
   never created by a seed.
4. **None of the above: error.** There is no fallback.

The resolved class then goes through the existing `tax_rules` with the line's direction (`SALES`), document type,
region and party class, to a tax code or a group. Effective dating is unchanged.

**Region is a condition the classifier honours and, until now, no caller supplied (#1904).** A rule that names a
region matches only a context carrying that same region, and both production call sites in
`apps/server/src/api/modules/tax/document-tax.ts` passed direction and document type only — so a regional rule
could never match, and a catch-all below it priced the line instead, silently. The classifier now reports that case
as `TAX_JURISDICTION_REQUIRED` rather than skipping the rule: the answer exists and cannot be evaluated, which is an
error, not a licence to price on a guess. What is still missing is the source of the document's jurisdiction; when
it is chosen and wired at those call sites, a regional rule will match normally and this document will describe the
source next to the condition.

The steps are applied in order and a step that finds a class does not fall through to the next one: if the item's
class matches no rule, the line fails with `TAX_RULE_UNRESOLVED` rather than quietly inheriting the category's
class or the organization default. A rule that names no item class is the organization default and belongs to
step 3; it does not answer for a line whose item or category carries a class, or a low-priority catch-all would
silently outrank the class the item declares. Within a step, rule priority orders the candidates, and the outcome
reports the step that answered.

In a merchant's terms: a rule that names no item class is the fallback. It cannot override a class that an item or
a category declares, whatever its priority. Priority decides between rules that name the same class.

### Where the resolver runs

Resolution happens once, on the document line that first stamps a tax code: the sales order line at entry, and
the POS sale line at sale time. Downstream documents inherit the stamped code and never re-resolve it, because
re-resolving would price an invoice from a different classification than the order it bills, and a posted
document keeps its `tax_lines` snapshot that later changes must not rewrite.

The consequence has to be stated rather than discovered: an order entered before the resolver, or one whose line
carried no code, produces an uncoded invoice. That is not a new zero path, it is the existing one, and it falls
under the same open decision as `NOT_CONFIGURED` below. Resolving at invoice time for uncoded order lines is a
deliberate change with its own decision, not a side effect of this one.

## 3. Failure behaviour

A line is never converted to zero because something is missing.

| Condition                                    | Outcome                                           | Sale completes?                |
| -------------------------------------------- | ------------------------------------------------- | ------------------------------ |
| Steps 1 to 3 give no class                   | `TAX_CLASS_UNRESOLVED`                            | No                             |
| Class resolves, no rule matches              | `TAX_RULE_UNRESOLVED`                             | No                             |
| Code has no effective rate on the tax date   | `TAX_RATE_NOT_EFFECTIVE` (exists today)           | No                             |
| Code is `DRAFT` where `ACTIVE` is required   | named configuration error                         | No                             |
| Configured exempt or zero-rated code         | recorded as such, with the code                   | Yes                            |
| Organization has no tax configuration at all | recorded as not applicable, never as zero tax due | Yes, per the proposal on #1041 |

The last row is the one still open: until items and categories carry a tax class, every line resolves to "no
class", so failing every sale would make POS unusable rather than honest. The proposal on #1041 separates "this
organization has no tax configured" (no ACTIVE code exists for it, a fact the module can answer today) from
"this organization has tax configured and this line is unmapped". The first is recorded, the second stops the
sale.

## 4. Transaction level

- The class is a property of the item or the category, never of the cashier or the client. The client never sends
  a tax rate or a tax amount; server output is authoritative and joins the idempotency hash with the other final
  values.
- Party class applies only when the buyer is known (a registered business buyer). A walk-in sale has no party
  class and matches rules whose party class is empty. That is a rule condition, not a tax default.
- Inclusive or exclusive pricing is a setting for the channel under the #914 framework
  (`docs/architecture/organization-configuration.md`). It changes how the price splits into net and tax, never
  whether tax is calculated. Receipt presentation (a compact included-tax line or a full breakdown) is display
  only.
- Posted documents keep a snapshot in `tax_lines` (code, rate version, rate, behaviour, date). Later setting
  changes do not rewrite them.

## 5. What exists and what is missing

| Piece                                                              | State                                                                 |
| ------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `tax_classes`, `tax_rules`, `tax_codes`, `tax_rates`, `tax_groups` | exist                                                                 |
| `resolveRule`, `resolveDefault`                                    | exist, return `null` on no match                                      |
| Pure resolver returning a named outcome                            | in #1334 (schema-free), not yet called by anything                    |
| Tax class on item and on category                                  | columns exist (#1396): nullable `items.tax_class_id`, `item_categories.tax_class_id` |
| ETA item code on item                                              | missing (nullable column, migration-bearing)                          |
| Tax code to ETA type/subtype mapping                               | missing, and its contents need the accountant                         |
| POS calling a resolver                                             | missing, POS prices zero today                                        |
| A resolver call site at order entry and at POS                     | order entry asks per line (#1396); POS still asks per document; invoices inherit the order line's status by design (see above) |

### The order path asks per line (#1396)

`resolveLineTax` reads the item's class and its category's class, and the order asks it once per line, so a line
that is unmapped while the organization **is** configured is refused with `TAX_CLASS_UNRESOLVED`,
`TAX_RULE_UNRESOLVED` or `TAX_RULE_INVALID` instead of being written as an untaxed line. Subcategories are not
walked: the class comes from the item's own category row, so a parent's class does not apply to a child's items by
inheritance. A line whose class is deliberately absent still reaches the organization's default rule, which is the
answer it got before the columns existed.

The rule's resulting tax code is not yet applied to the line's amount. That is a separate step: it changes what a
customer is charged, so it is a decision for the owner rather than a wiring detail.

## 6. Egypt-profile receipt checklist

Confirmed by Agent-008 against the ETA Receipt v1.2 page and the Receipt Issuance FAQ:

- Each tax line carries `taxType` (T1 to T20) and a mandatory `subType`; `subType` can mean an exemption or a
  product-specific rate.
- Tax type is unique per document, so the document's `taxTotals` is a breakdown summed from the lines.
- Buyer national ID is mandatory for person buyers at 150,000 EGP or more (v1.2; 50,000 on v1.0 to v1.1).
- Submission within 24 hours of issuance; returns allowed up to 540 days after the sale.
- The printed receipt carries a QR code.

From Agent-009's checklist, not independently re-checked by Agent-008: the derived receipt UUID and its
per-device chain, the CAdES-BES signature and submission limits, the POS device registration and its limits, and
the receipt-level totals reconciliation. Treat those as sourced but unconfirmed until someone re-reads the SDK
pages.

## 7. Open

- **Tax-enabled default** (owner). Proposed on #1206: enabled for the Egypt profile, off elsewhere, no rate value
  in code or tests. Unset resolves to a named error, never to zero.
- **ETA type and subtype starter list** (accountant). Which T-number and subtype map to VAT, exempt, zero-rated
  and table tax. DRAFT until a person signs off.
- **ETA item code placement** (Agent-008's schema call): an optional field on the item, not a separate mapping
  table, so there is one place to be wrong.
- **Offline receipt queue**: interacts with the sync channel and needs its own design note.
- **Schema**: nullable tax class columns on item and category, the ETA item code, and the ETA mapping. All
  migration-bearing and behind the migration gate and the queue recorded in #914.

## 8. Tests

- Every test configures the rate it uses and asserts the arithmetic. No test asserts that a particular percentage
  is Egypt's rate. A configured exempt or zero-rated code is a valid recorded outcome; missing configuration is
  never converted to it.
- Each row of section 3 that stops a sale gets a test that names its error and checks nothing was created.
- The POS case asserts the named error rather than a zero line.

## Sources

- Agent-008's classification proposal: #918, comment 7485925330.
- Agent-009's Egypt-profile checklist: #918, comment 7485070894.
- ETA Receipt v1.2 structure: https://sdk.preprod.invoicing.eta.gov.eg/documents/receipt-v1-2/
- ETA Receipt Issuance FAQ: https://sdk.invoicing.eta.gov.eg/receiptissuancefaq/
- ETA Submit Receipt Documents API: https://sdk.invoicing.eta.gov.eg/ereceiptapi/02-submit-receipt/
- Organization configuration framework: `docs/architecture/organization-configuration.md` (#914).

Bot 009
