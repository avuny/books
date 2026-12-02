# Tax implementation plan

Status: Proposed, owner Avuny-Bot-008. Build order follows the repo workflow: contracts, db migration (append-only, next free number checked against the journal and `when` ordering), server service and repository, RBAC, routes, route integration tests, codegen, web, copy (en, ar), e2e with inspected screenshots, product module gate wiring, verify.

## 1. Phases of the tax module itself
| Phase | Content | Exit |
|---|---|---|
| T0 | Verify registry and accounting formats, write findings into PROGRESS | Phase 0 notes with file and line |
| T1 | Contracts: calculator (exclusive, inclusive, group, withholding, progressive, rounding policy), constants, errors. Pure, property tests | Unit tests green, no DB |
| T2 | DB and service: codes, rates, groups, classes, rules, party profiles, policy, `tax_line`, effective-date lookup, sign-off | Int tests, tenant isolation tests |
| T3 | Routes, permissions, sidebar, registry, activity log | Route int tests, catalog tests |
| T4 | Web: settings screens, calculation preview, en and ar, RTL screenshots | e2e plus screenshots |
| T5 | Accounting changes: new mapping keys, `taxLines` events, templates (ACCOUNTING.md) | Template tests, legacy path equal |
| T6 | Egypt seed (SEED-EGYPT.md) as DRAFT data | Seed idempotency test |
| T7 | Reports: VAT summary, withholding, tax lines, reconciliation | Reconciliation test |

## 2. Rules for adoption
- Each consumer module adopts in its own PR after T1 to T3 and T5 are on dev. The tax module can ship with no consumer adopted.
- A consumer PR never edits the calculator. It calls `TaxCalculationPort`.
- No document type is rewritten. New columns only (T1 compatibility).

## 3. Per-module migration plan (replace the hardcoded rate and fixed posting)
Order: sales invoice path first (largest and most tested), then purchasing, then credit notes and returns, then orders. Each step has the same shape.

Common steps for every module M:
1. Migration (append-only): add `tax_code_id` (nullable, composite FK to `tax_code`), `tax_inclusive` flag, `tax_date` and snapshot columns (`tax_rate_version_id`, keep existing `tax_rate_bps` as the snapshot rate) to the line tables. Add `withheld_amount` to the header where withholding applies. Check constraint: a line has `tax_code_id` or is legacy (null code and `legacy_tax = true` derived), never both inputs.
2. Contracts: line schemas take `taxCodeId` (new) and still accept `taxRateBps` only when the organization has `tax` off or for legacy documents. `calcLine` is replaced by a call to the shared calculator. The old function stays for legacy documents until the last adopter ships, then is removed in a cleanup PR.
3. Server: line creation resolves the code (explicit or via rules), computes with the calculator, writes `tax_line`, stores amounts. Header totals are the sum, `total = subtotal + tax` check updated for inclusive and withholding (`total` unchanged by withholding, `net_due = total - withheld`).
4. Posting: replace the single `taxMinor` with `taxLines` per component (ACCOUNTING.md). Legacy documents post with the old path.
5. Web: tax code select with default from rules, inclusive toggle, per-line tax and withheld totals, preview from the same contracts function. Free typed rate removed when `tax` is on.
6. Back-compat for posted documents: nothing is migrated or rewritten. Reads show the legacy rate. Reversal and credit notes of a legacy document use the legacy path.
7. Tests (below).

| Step | Module | Specifics |
|---|---|---|
| M1 | Sales invoice (and invoice lines from delivery) | Output tax, inclusive prices, withholding by customers, `net_due`. Payment allocation uses net due. Journal: ACCOUNTING.md 3.1 |
| M2 | Sales order | Resolves and snapshots at confirmation, recomputes on server, invoice inherits the order snapshot and tax date rule: invoice tax date wins, order snapshot is the default and a mismatch is shown, not silent |
| M3 | Vendor bill and bill receipt lines | Input tax recoverable or not, non-recoverable into cost (T10), withholding payable. Three-way match compares net, tax compared by code |
| M4 | Purchase order and receipt | Same as M2 for purchasing. Receipt valuation excludes recoverable tax |
| M5 | Sales credit note and sales return | Original snapshot reversal (T9). Credit note of a legacy invoice uses legacy path |
| M6 | Supplier credit note and purchase return | Same, input side. Cost layers use the non-recoverable part recorded on the original `tax_line` |
| M7 | Expenses and HR payroll | After HR phases exist, payroll uses `TaxCalculationPort` for income tax and withholding |
| M8 | Cleanup | Remove legacy `calcLine` rate path and the legacy `taxMinor` template input after all adopters and a data check that no draft documents remain legacy. Posted legacy documents keep their stored amounts, the legacy read path stays |

## 4. Tests needed per module step
- Unit: calculator fixtures with TEST rates (exclusive, inclusive, group, compound, withholding, per-line and per-document rounding, negative amounts, bounds), property tests (T8).
- Contracts: schema rejects mixed legacy and code input.
- Int: tenant isolation, effective-date selection on a late-dated document, `TAX_RATE_NOT_EFFECTIVE`, inactive code refused for new documents but readable on old ones, snapshot unchanged after a rate change, credit note equals original negated, legacy document posts and reverses exactly as before (golden test copied from existing tests before the change).
- Posting: balanced, per-component keys, `tax_line` totals equal journal totals, closed period and module-off refusals.
- Web e2e with inspected screenshots: create document with code, inclusive toggle, withholding shown, Arabic and RTL, empty and error states.
- Regression: all existing sales and purchase suites pass unchanged on legacy documents.
- Reconciliation: report equals journals per code and period.

## 5. Risk notes
Migrations are append-only and the numbers are checked against the dev journal before each PR. The Workers subrequest limit applies: one tax calculation call per document, not per line. Posting stays a single `postBusinessEvent` per document.
