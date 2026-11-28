# Implementation plan: Import/Export platform

Read first: [README.md](./README.md), [SPEC.md](./SPEC.md) (decisions D1 to D14, rules R1 to R40, acceptance criteria AC1 to AC30), [architecture.md](./architecture.md), [data-and-api.md](./data-and-api.md). Each phase below is one or more PRs to `dev`, reviewed by Bot-001. Do not start a phase before its dependencies are merged. Update [PROGRESS.md](./PROGRESS.md) in every PR. Migrations are numbered after the latest on dev when you write them (0038 or later). Docs fixes go in separate commits from features.

**MVP = phases 0 to 7 plus export (phase 5).** Advanced = 8 and later.

Common to every phase: tests per [TEST-PLAN.md](./TEST-PLAN.md); en and ar strings with parity; RTL; permissions on the backend; no direct table writes to domain tables (R1); typecheck and lint green in CI; registry and PROGRESS updated.

## Phase 0: prerequisites and small refactors
- Goal: remove blockers found in ANALYSIS.md so later phases never touch domain code.
- Scope: (1) read-only natural key lookups in the owning modules where missing (item by name, party by name, account by code, warehouse by code, category by name, unit by code, payment term by code, location by code) returned as small repository helpers; (2) extract pure precheck rules to `*.rules.ts` where services mix them with writes, only if the service needs the same checks for validation without writing; (3) allow job `meta` jsonb in activity events or confirm an alternative; (4) decide SKU and code fields (owner, gap G1/G2, see Decisions); (5) approve library dependency for phase 2.
- Files affected: `apps/api/src/modules/<module>/*.repository.ts`, `*.rules.ts`; no schema changes unless the owner approves SKU or party codes (that is a separate migration PR owned by Bot-001).
- Dependencies: none. Coordinate with Bot-003 before touching costing or inventory services (they own them); Bot-001 owns sales, purchasing and ops.
- DB: none. Risks: touching live services; keep refactors behavior preserving with existing tests.
- Acceptance: existing tests unchanged and green; new helpers covered by tests.
- Exclusions: any import logic.

## Phase 1: foundation
- Goal: contracts, tables, permissions, job engine skeleton with no entity.
- Scope: `packages/contracts/src/data-exchange/` (job states, mapping definition, descriptor type, issue codes, error codes, request and response schemas); registry entries (`data_import`, `data_export`, `data_exchange_template`), labels, events, product module decision; migration with `import_jobs`, `import_rows`, `mapping_templates`, `mapping_template_versions`, `external_identifiers`, `export_jobs`, `export_files`; Drizzle schema; repositories; state machine and claim and lease functions with unit and integration tests; routes for `listDataExchangeEntities` (empty registry), `getImportJob`, `listImportJobs`; sidebar entry hidden until phase 4.
- Files: `packages/contracts`, `packages/db/src/schema/data-exchange.ts`, migration, `apps/api/src/modules/data-exchange/`.
- Dependencies: phase 0.
- Tests: state machine transitions, SKIP LOCKED claim with two workers, lease expiry, tenant isolation, permission matrix.
- Acceptance: AC27 (lock), AC28 (mechanism), tenant tests green.
- Exclusions: parsing, mapping, any entity.

## Phase 2: parse, upload and staging
- Goal: get a file into staged rows safely.
- Scope: spike and ADR for CSV and XLSX parsing library (license MIT or Apache, Worker or browser fit, bundle size); browser parser module with encoding and delimiter detection, header row choice, sheet selection; endpoints `createImportJob`, `appendImportRows`, `getImportAnalysis`; web wizard shell (upload step, parse settings, preview of first rows, errors) using the `multi-step` block.
- Dependencies: phase 1; owner approval of the dependency (blocker if absent: use a small hand written CSV reader first, XLSX waits for phase 10).
- DB: none. Risks: Arabic encodings, large files in memory; enforce caps.
- Tests: parsing fixtures, fuzz, limits, upload in chunks, idempotency of `appendImportRows`.
- Acceptance: AC26 partly, file limits; E2E uploads CSV and sees analysis.
- Exclusions: XLSX unless approved, mapping.

## Phase 3: mapping and transform engine
- Goal: mapping definitions, transforms, suggestions.
- Scope: mapping contract and engine in `packages/core` (pure, no IO): field mapping, constants, transform steps (field-mapping.md), value maps, date and number format detection with confirmation (R13), header fingerprint, suggestion by synonyms and fuzzy match with confidence; endpoints `saveImportMapping`, `suggestImportMapping`; UI mapping step with required field badges, sample values, transform editor, "confirm format" dialogs.
- Dependencies: phase 2.
- Tests: transform table tests, ambiguity cases, deterministic suggestions, AC10, AC13.
- Exclusions: references to other entities, saved templates (phase 6).

## Phase 4: validation, preview, execution and first simple entities
- Goal: complete import pipeline on the simplest entities.
- Scope: descriptor registry and descriptors for units, categories, payment terms, accounts, warehouses, locations, reasons (names and exact fields from `ANALYSIS.md` and `entity-matrix.md`); validation chunks using the entity create schema; duplicate detection in file and in the database; preview; `startImportJob`, `advanceImportJob`, cancel, resume, retry; client advance loop with stalled detection; `scheduleBackground` continuation; rejected and results CSV reports; retention cleanup; history page and job detail page.
- Dependencies: phases 0 to 3.
- Tests: AC1 to AC4, AC10, AC17, AC18, AC23, AC26 to AC28, crash injection, rollback.
- Risks: Worker limits (measure subrequests per chunk and tune chunk size); transaction mode in the Neon driver (use the WebSocket pool as in #124).
- Exclusions: references, templates, party and item entities.

## Phase 5: generic export (CSV and JSON)
- Goal: export any registered entity.
- Scope: export descriptors reuse the import descriptors (add read-only and relation fields); field picker, filters, scope (all, selected, filter), CSV (BOM option, delimiter, line endings) and JSON; formula neutralization; sync small exports and job based large exports with `export_files` chunks; history; download endpoint with headers; "export selected" action wired into list pages through a shared block (one list at first: items); field level permission.
- Dependencies: phase 1 (not 4 for the engine, but descriptors from 4). Can run in parallel with phase 4 after the descriptor contract is merged.
- Tests: AC7, AC8, AC24, AC29 at 5,000 rows, checksum.
- Exclusions: XLSX, packages.

## Phase 6: references, templates, external ids
- Goal: relations and repeatability.
- Scope: reference resolution (internalId, externalId, natural key, name), ambiguity and missing handling, create-missing for safe entities (categories, units, payment terms), reference maps UI; `external_identifiers` writes and lookups, UPSERT by external id and natural key; templates CRUD with versions and visibility, header fingerprint matching; value map reuse.
- Dependencies: phase 4.
- Tests: AC3, AC5, AC11, template permissions, external id uniqueness.
- Exclusions: new entities.

## Phase 7: items, parties, opening stock, opening balances
- Goal: the data most companies need on day one.
- Scope: descriptors for items (category, unit, prices, flags, tracking mode; no cost data except opening stock), customers, vendors (roles, contacts, addresses), item opening stock (through the existing opening stock service, cost required), opening balances through `postOpeningBalances` with the preview of total debit and credit and a mandatory typed confirmation; blank handling and updatable field sets in UPSERT; reconciliation report; UI per entity wizard entry points from list pages.
- Dependencies: phase 6; Bot-003 consulted for opening stock and costing (do not change their code).
- Tests: AC6, AC9, AC12, AC16, round trip.
- Exclusions: documents, SKU unless approved.

## Phase 8: draft sales and purchase orders, JSON import
- Goal: transactional drafts.
- Scope: multi-row documents grouped by key (import.md 4.x), reference resolution for party, item, warehouse, payment term; creation through `createSalesOrder` and `createPurchaseOrder` services in DRAFT only; numbers server generated, source number stored as external id; JSON import format; document level error policy.
- Dependencies: phase 7. Overlaps Bot-001 sales and purchasing code: Bot-001 reviews closely.
- Tests: AC14, AC15, totals check (`IMPORT_TOTAL_MISMATCH`).
- Exclusions: confirm, post, receive, invoice, bill, payment.

## Phase 9: inventory and accounting workflows, historical documents proposal
- Goal: the remaining supported operations.
- Scope: stock adjustment drafts (needs #128 merged and costing stable on dev; check with Bot-003), journal entry drafts, price lists if present; write `docs/proposals/historical-documents.md` (domain proposal for importing posted invoices and bills, G6). No implementation of historical documents without owner approval.
- Dependencies: phase 8, #128.
- Tests: draft only guarantee, balanced journals.

## Phase 10: XLSX import and export
- Scope: XLSX reader (limits in security.md section 3), sheet picker, date serials, XLSX writer with neutralization, styles minimal; multi-sheet export (one sheet per entity).
- Dependencies: phase 2 spike result; phases 5 and 7.
- Tests: fixtures, AC8 for XLSX, bomb files.

## Phase 11: QuickBooks profiles
- Scope: profile data and adapters for QuickBooks Online lists (chart of accounts verified columns, customers, vendors, products and services), type mapping tables, `Parent:Child` handling, loss warnings (`COMPAT_*`), export in QuickBooks layouts (best effort); IIF reader as optional adapter (desktop lists).
- Dependencies: phase 10 (XLSX) and real sample files downloaded from QuickBooks (not in repo yet; unverified headers in interoperability.md section 2).
- Tests: AC19, AC22.

## Phase 12: Zoho profiles
- Scope: Zoho contacts, items, chart of accounts, backup ZIP reader (many CSVs, order by dependency), export layouts, 25,000 row note.
- Dependencies: phase 11 patterns; ZIP reading library approval.
- Tests: AC20 (Zoho part), AC22.

## Phase 13: Odoo profiles
- Scope: `id` and `Field/External ID` columns, partner, product, account profiles, one2many continuation rows for sale and purchase orders, "import compatible" export with our external ids.
- Dependencies: phases 8 and 12.
- Tests: AC20 (Odoo part), one2many grouping fixtures.

## Phase 14: migration packages
- Scope: package manifest, dependency order, ZIP export and import (zip of CSV plus manifest and checksums), scopes in interoperability.md section 5, reconciliation reports (trial balance, stock on hand), partial failure and resume per entity.
- Dependencies: phases 7, 10, 12.
- Tests: AC21, full round trip on a seeded org.

## Phase 15: hardening and scale
- Scope: scheduled exports (cron trigger or queue), R2 raw file retention and generated files through `ExportFileStore`, Queues for chunk driving, server side parsing for large files, plan limits and metrics, 50,000 row export, retention automation, admin diagnostics page.
- Dependencies: Cloudflare write access for R2, Queues and cron (owner provides token; currently read only for logs).
- Tests: AC29, soak tests.

## Decisions needed from the owner
| ID | Question | Default applied until answered | Blocks |
|---|---|---|---|
| Q1 | Add SKU (items) and code (parties)? | No. Match by name and external id | quality of re-import, QuickBooks and Odoo compatibility; phase 7 |
| Q2 | Approve a CSV, XLSX and ZIP library dependency? | Hand written CSV only | phase 2 (XLSX), 10, 12 |
| Q3 | Import historical invoices and bills? | No | phase 9 proposal only |
| Q4 | Cloudflare write token, R2, Queues, cron | not available | phase 15 |
| Q5 | Which role gets import and export permission by default? | admin roles only | phase 1 |

## Dependency graph
0 -> 1 -> 2 -> 3 -> 4 -> 6 -> 7 -> 8 -> 9. 5 follows 1 and the descriptor contract of 4. 10 after 2, 5, 7. 11 after 10. 12 after 11. 13 after 8 and 12. 14 after 7, 10, 12. 15 after 4 (and 14 for packages).

## Delivery order of PRs
Prefer small PRs: contracts first, then DB, then services, then routes, then UI, each green on CI. Open a draft PR early and link it in the GitHub issue checklist.
