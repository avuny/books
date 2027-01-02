# Tax progress

| Item | State |
|---|---|
| Spec, accounting, registry, seed structure, plan, tests, decisions, kickoff prompts | Written (docs only), awaiting review |
| Owner | Avuny-Bot-008 (Khaled, 2026-12-03 00:52, D-15, logged in the 2026-12-01 answers file section E) |
| T0 findings | Done, below |
| T1 pure calculator and property tests | PR 1 (this PR). `packages/contracts/src/tax/`. CI is the only proof for integration, nothing integration-level in this phase |
| T2 DB and service | PR 2: migration `0080_tax_core` (numbered at branch time, recheck at merge, D-9), schema `packages/db/src/schema/tax`, server module `apps/server/src/api/modules/tax` (repository, service, `TaxCalculationPort`), unit specs. Integration and tenant isolation tests are written but CI is the only proof, not run locally (no Postgres here) |
| T3 API and registry | PR 3 (this PR). Permission catalog, error map, mappers, hono routes (`/organizations/{orgId}/tax/...`), module gate, sidebar map, contracts registry entries, en/ar locales, route integration tests (CI is the only proof, no Postgres here) |
| T4 Web | PR 4 (this PR). Settings screens (codes, rates, groups, classes, rules, party profiles, policy) and the calculation preview, en and ar copy, RTL screenshots in e2e. D-17: `tax` added to the free/pro/max plan module lists |
| T5 to T7, consumers M1 to M8 | Not started |
| Statutory figures | None entered. Tests use named TEST fixtures only. Sign-off by Khaled or his accountant (D-TAX-3) |

## T0 findings (formats verified on dev at f9792354)
- Module registry: `packages/contracts/src/modules/product-modules.ts` holds `PRODUCT_MODULE_KEYS` (line 18) and per-module entries with `dependsOn`, `softDependsOn` (line 60) and `defaultOn` (line 64). `registry.ts` and `catalog.ts` hold sidebar and catalog entries, `catalog.test.ts` checks them. `tax` is not added in T1 (registry is T3, no registry PR in PR 1).
- Accounting keys: `INPUT_TAX` (account 1150) and `OUTPUT_TAX` (2120) in `packages/contracts/src/accounting/chart-of-accounts.ts` lines 64, 76, 148, 149, 193, 194, enum list in `constants.ts` lines 49 and 50. New keys come in T5.
- Posting today: templates take a single `taxMinor` per event (`accounting/schemas.ts` lines 362 to 426, used in `posting-templates.ts` around lines 89 to 142). `taxLines` is a T5 change, the legacy `taxMinor` path is golden-tested there.
- Legacy rate math: `packages/contracts/src/purchase-order/rules.ts` `applyRateBps` (line 71) and `calcLine` (line 108), exclusive only, per line. Not touched in T1.
- `feature.tax_rates` is in `docs/modules/saas-architecture/FEATURES-SPEC.md` lines 75 and 195, replaced by the `tax` module gate in T3.
- Contracts module wiring is generated: `scripts/generate-barrel.ts` updates `src/index.ts` and the `package.json` exports map, both included in PR 1.
- `fast-check` is not a dependency. T1 property tests use a seeded PRNG (fixed seeds, so failures reproduce) to avoid changing the lockfile.

## T1 notes
- Calculator: `calculateTax` (exclusive, inclusive, group, compound, withholding, exempt, zero rated, per-line and per-document rounding) and `calcProgressive` (brackets, annualization, exemption and relief as parameters). Pure, bigint, no floats, errors as `TAX_CALC_*` codes.
- Inclusive lines: tax is the remainder of the entered gross, residual moved to the largest component.
- Per-document rounding groups by tax code per component position. A code used at two different positions on different lines is rounded once per position.
- Inclusive lines do not take part in per-document adjustment, their tax stays the remainder.
- Locales for the new error codes come with the API and web phases (T3, T4).

## T2 notes
- Tables: `tax_codes`, `tax_rates`, `tax_groups`, `tax_group_members`, `tax_classes`, `tax_rules`, `tax_party_profiles`, `tax_policies`, `tax_lines`. Bracket sets (progressive income tax) are not in T2: the plan lists them with HR payroll (M7), and the calculator already takes brackets as input.
- Rate overlap: enforced by the service under a row lock on the code, plus a partial unique index (one open ended row per code) and a unique start date. No exclusion constraint, it needs `btree_gist`, which the repo does not use.
- Sign-off: `signed_off_by` and `signed_off_at` on the code, a CHECK refuses ACTIVE on a statutory kind without them, the service needs the separate `signoff` action. The service takes an `authorize` function, T3 binds it to the RBAC permissions (`signoff:tax_code` etc.). Nothing here activates a statutory figure and no rate is seeded.
- `TaxCalculationPort.calculate` returns the calculation plus snapshot rows. The owning document writes them with `writeSnapshot` in its own transaction (T12). One call per document.
- Not wired yet (T3): routes, permission catalog entries, sidebar, registry, activity-log action names (the service passes `tax_code.created` style strings), locale files for the new error codes.

## T3 notes
- Permission catalog: `tax.permissions.ts` maps every registry action to a `PermissionKey` (`list/create/read/update/delete/signoff` per resource). The service's `can()` calls now use the precise keys; T2's broad `write` action is gone.
- Routes: one hono file per resource under `hono-routes/`, mounted at `/organizations/{orgId}/tax` in `routes.ts`. Codes CRUD plus signoff/activate/deactivate, rates list/create, groups CRUD plus activate/deactivate with member replacement, classes CRUD, rules CRUD, party profiles list/upsert/read/delete, policy read/update, `POST /calculate` (preview, `read:tax-code`). Bracket sets stay deferred to payroll (M7), reports to T7.
- Error maps are per route (payment-term precedent): `pickTaxErrors(...)` in `tax.error-map.ts` keeps each route's error statuses inside its declared OpenAPI responses. New codes `TAX_CODE_NOT_DRAFT`, `TAX_GROUP_NOT_DRAFT`, `TAX_CLASS_IN_USE`, `TAX_RULE_NOT_FOUND`, `TAX_PARTY_PROFILE_NOT_FOUND` with en/ar messages.
- Deletes stay conservative: codes only while DRAFT with no rates, groups only while DRAFT, classes blocked while referenced (`TAX_CLASS_IN_USE`). Updates to codes/groups/rules/classes revalidate references (`validateGroupMembers`, `validateRuleRefs`).
- Registry: 9 tax module entries (codes with sidebar under the accounting group, rates, groups, rules, classes, party profiles, bracket sets with signoff, policy read/update, report read). `plannedModules` no longer lists tax. Sidebar key `taxCode` under `tax-code`, module gate `tax: ["tax"]`.
- Locales: 9 resource labels plus the signoff action in en.json and ar.json.
- Tenant isolation: every repository query filters `org_id`; the int tests create a second org and cross-check reads, writes and activation. CI runs them against Postgres.

## T4 notes
- One feature module `apps/web/src/features/tax-module` behind the single `/organization/{orgId}/tax` route the registry sidebar entry points to, with tabs: codes (rates panel per code, signoff/activate/deactivate, draft-only delete), groups (member picker), classes, rules, party profiles (party combobox from the party module), policy (rounding mode), calculate (preview against POST /tax/calculate).
- Copy lives in `packages/contracts/src/tax/locales` (en/ar, parity test) and flows to the web namespace `tax` and to the server intl namespace (error messages for `errorTrans`). Enum labels are static maps in `labels.ts` because typed i18n keys cannot be template strings.
- D-17 (answers file, 2026-12-01): "basic tax on by default across plans", so `tax` is added to the free, pro and max plan module lists in `system-plans.ts`. The plan seed test derives its expectations from the same definitions, no snapshot to update.
- e2e `apps/web/e2e/specs/tax.e2e.ts`: en, ar (RTL) and narrow variants, full-page screenshots attached to the report, sideways-scroll and axe checks, TEST fixtures only. e2e runs in CI; there is no browser here.

## T7 notes
- Routes under `/organizations/{orgId}/tax/reports/`: `vat-summary`, `withholding`, `tax-lines` (limit, default 1000, `truncated` flag) and `reconciliation`. Query is `from` and `to` (YYYY-MM-DD, on tax date). Permission `read:tax-report` (registry `tax_report.read`). Read only, no write.
- The report math is pure and lives in `packages/contracts/src/tax/reports.ts` (`buildVatSummary`, `buildWithholdingReport`, `buildReconciliation`), unit tested with TEST fixtures. The server only fetches rows.
- Only snapshot lines of POSTED documents are read. Today that is sales invoices (joined to `sales_invoices` with status POSTED). Each module that adopts tax in its own PR (M3 to M6) adds its document type to `listReportLines` and `journalTaxTotals` in `tax.repository.ts`, and the sign and side rules for it are already in `reports.ts` (credit notes count against the period, purchasing is the INPUT side).
- VAT totals use codes of kind VAT only. Other kinds are listed in rows and never netted against VAT. Withheld lines are in the withholding report, not the VAT summary.
- Reconciliation (X5) compares, per account mapping key (`OUTPUT_TAX`, `INPUT_TAX`, `WITHHOLDING_TAX_RECEIVABLE`, `WITHHOLDING_TAX_PAYABLE`), the tax line totals with the net journal amount of the same documents' journal entries on the mapped account. The journal has no tax code, so the comparison is per key; the tax-line side shows the per-code split to trace a difference. Non-recoverable input tax posts into cost (T10) and has no key.
- Not in this step: the report screens in web (SPEC section 10, reports under accounting), a posted-journal link column on `tax_lines`, and the settlement of withholding.

## M3 and M4 notes (issue #586, purchase order and vendor bill)

- Purchase order lines and vendor bill lines take an optional `taxCodeId`. A line carries a code or a legacy rate, never both (`PURCHASE_ORDER_TAX_CONFLICT`, `VENDOR_BILL_TAX_CONFLICT`). A refused calculation or a code without the tax module returns `*_TAX_REJECTED`. Codes only, not groups. Migration 0086 adds the columns and the `ck_*_withheld` checks.
- Purchase order: priced with direction PURCHASES at the order date, re-stamped at confirm, snapshot written once (document type PURCHASE_ORDER). Header carries `withheldAmount` and `taxDate`.
- Vendor bill: the code defaults from the order line through the receipt (create from receipt). The typed amount is the line amount; an inclusive code treats it as gross. `tax_input_amount` keeps the typed amount so re-pricing at posting and the edit form start from it. Priced at the bill date, snapshot written at post with the real line ids (document type VENDOR_BILL).
- Posting: `supplier_invoice` takes `nonRecoverableTaxMinor` and `withheldMinor`. Recoverable tax debits input tax, non-recoverable tax debits TAX_EXPENSE_NONRECOVERABLE (expensed, not capitalised into inventory cost layers), withheld credits WITHHOLDING_TAX_PAYABLE, and Accounts Payable is credited with total minus withheld.
- Net due (total minus withheld) is used by the vendor payment cap, supplier credit note cap, AP aging, supplier statement and the AP reconciliation subledger.
- Reports: `listReportLines` and `journalTaxTotals` now include POSTED vendor bills. Purchase orders post nothing and are not reported.
- Receipt valuation is unchanged: receipt value never included tax.
- Open: a database-backed posting test that reconciles bill tax lines to the journal needs the seeded receipt chain and is not in this PR. The amounts are covered by the posting template tests and the pure reconciliation test.

## M5 and M6 notes (issue #587, credit notes and returns)

- Sales credit note (M5, PR #604): at post it writes its share of the invoice snapshot as SALES_CREDIT_NOTE rows, in the posting transaction. Rows are stored positive and `taxReportSign` counts them against the period. Withheld rows reverse with the credit (#972): the journal credits WITHHOLDING_TAX_RECEIVABLE for the withheld share and the receivable for the rest, and the credit amount is gross (net + tax). A legacy invoice (no snapshot rows) writes nothing.
- Supplier credit note (M6): each credited bill line takes its share of that bill line's VENDOR_BILL snapshot (`reverseLineTax`, cumulative-difference rounding against prior credited net and tax from `creditedSoFar`, so partial credits sum to the original tax exactly and a credit after an over-credit carries a negative tax line reversing the excess, option B on #964; whole line returns the original). The preview is read-only so a draft and the post use the same numbers. Recoverable tax reverses input tax. Non-recoverable tax goes back to TAX_EXPENSE_NONRECOVERABLE through `nonRecoverableTaxMinor` on `supplier_credit_note`, and the payable debit includes it, mirroring `supplier_invoice`. A legacy bill line keeps the rate in basis points and rounds cumulatively the same way, negative excess included. Rows are written with the post, error `SUPPLIER_CREDIT_NOTE_TAX_REJECTED` rolls it back.
- Purchase return: posts goods at engine cost only (`supplier_return_goods`) and no tax, so it has nothing to reverse. Cost layers are unchanged because #586 expenses non-recoverable tax instead of capitalising it, so there is no non-recoverable part inside a cost layer to take out.
- Reports: `listReportLines` and `journalTaxTotals` include POSTED sales and supplier credit notes. A reversed note drops out of both.
- Withholding on a credit reverses proportionally (#972): the supplier journal debits WITHHOLDING_TAX_PAYABLE for the withheld share and AP for the rest, allocations settle AP only, and both credit headers carry `withheld_amount`. The sales return document exists (`sales-return` module/contracts/schema) but posts inventory cost only — no revenue, tax or receivable; output-tax reversal lives in the sales credit note, which carries an optional `sales_return_id` (`packages/db/src/schema/sales/sales-credit-note.ts:37`, `packages/contracts/src/sales-credit-note/schemas.ts:29`) and blocks return reversal while that note is live (#967). The link is optional, not enforced: a posted return can restock the goods with no credit note, and the output-tax question is open on its own issue, not settled here (correcting the F0 audit #668 defect 13 reading, which predates #967).

## #975 notes (tax settlement path)
- No remittance/refund route, event or template exists for `OUTPUT_TAX` / `WITHHOLDING_TAX_PAYABLE` (treasury F0 audit defect 12). The acceptance alternative is taken: manual journal is explicitly recorded as the interim settlement process in `ACCOUNTING.md` section 6, with allocation (one line per mapping key, one journal per tax type/period/payment), payment-account selection (the actual cash/bank GL account as the money leg) and method/reference recorded in the entry description, since the journal schema has no such fields.
- The guided settlement event stays D-TAX-11 / treasury F3: tax-owned settlement document, shared settlement-boundary account resolution, one balanced template event, source idempotency and reversal. No migration is written for it here and no statutory figure is entered.

## #2254 notes (rate entry in percent, same-day draft correction)
- The add-rate field takes a percent (`14` = 14%); conversion to basis points happens in the web form (`tax-rate-percent.ts`), the contract and storage stay in basis points (D-TAX-5). Entries past two decimal places are refused, not rounded. The `Rate (%)` / `النسبة (%)` label renders visibly beside the input (it was aria-only in the first cut, leaving a typed `14` with no visible unit; author pixel verdict on PR #2257), and the capture scene asserts the label text is visible with a value typed.
- `DELETE /organizations/{orgId}/tax/codes/{codeId}/rates/{rateId}` (`delete:tax-rate`) removes one rate row while its code is DRAFT, clearing any sign-off like adding a rate does; once the code leaves DRAFT it refuses with `TAX_CODE_NOT_DRAFT`, so a used rate is never deleted. Missing rate: `TAX_RATE_NOT_FOUND`.
- `TAX_CODE_NOT_DRAFT` copy now states the real rule (draft with no rates; delete its rates first), matching the Draft badge instead of contradicting it.
