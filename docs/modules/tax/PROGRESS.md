# Tax progress

| Item | State |
|---|---|
| Spec, accounting, registry, seed structure, plan, tests, decisions, kickoff prompts | Written (docs only), awaiting review |
| Owner | Avuny-Bot-008, named by Khaled in a Telegram message on 2026-12-03 00:51 Cairo (D-15 answered, `KICKOFF.md` and the 2026-12-01 answers file still list it as pending, see mismatch below) |
| T0 findings | Done, below |
| T1 pure calculator and property tests | PR 1 (this PR). `packages/contracts/src/tax/`. CI is the only proof for integration, nothing integration-level in this phase |
| T2 to T4 | Not started |
| T5 to T7, consumers M1 to M8 | Not started |
| Statutory figures | None entered. Tests use named TEST fixtures only. Sign-off by Khaled or his accountant (D-TAX-3) |

## Mismatch to report
`docs/modules/tax/KICKOFF.md` section 2 and `docs/decisions/DECISIONS-ANSWERS-2026-12-01.md` (lines 44 and 48) say D-15 is pending and nobody starts Tax. The owner assignment (Bot-008, core tax T1 to T4) now comes from Khaled's Telegram instruction of 2026-12-03. The answers file wins on conflicts, and it has no later entry for D-15. Needs a Decisions log entry on #479 and an update of both docs.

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
