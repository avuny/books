# Test plan: Import/Export platform

Convention: `docs/templates/TEST-PLAN.md`. No local Postgres: unit tests can run locally, integration and e2e run in CI, and CI is the authority. Acceptance criteria AC1 to AC30 are in [SPEC.md](./SPEC.md) section 6.

## 1. Layers

| Layer | Where | What |
|---|---|---|
| Unit | `packages/contracts/src/data-exchange/*.test.ts`, `packages/core/src/data-exchange/**.test.ts` | parsers, detectors, transforms, mapping engine, formula neutralizer, descriptor invariants, profile layouts |
| Descriptor invariants | contracts | every descriptor field resolves to the entity's `Create*Schema` or is marked derived; every entity key has a permission and a registry module; no descriptor lists an excluded field (status, number, accounting, costing) as updatable |
| Service integration | `apps/api/src/**/*.int.test.ts` (real Postgres in CI) | job lifecycle, claim and lease, idempotency, tenant isolation, permissions, rollback, retention |
| API | same, through Hono app | auth, envelope, error codes, download headers |
| Web component | `apps/web` vitest | wizard steps, mapping UI, preview, errors, RTL |
| E2E | Playwright (CI) | full wizard per phase scenario, export download, ar locale |
| Fixtures | `packages/core/src/data-exchange/__fixtures__/` | listed in section 3 |
| Performance | CI job, nightly or manual | 1,000 and 5,000 row jobs, 50,000 row export, checks request count and per request time |
| Security | integration and fuzz | section 4 |

Rule: every phase adds tests before its gate; no phase gate passes on manual checks alone.

## 2. Acceptance criteria mapping

| AC | Test (type) | Phase |
|---|---|---|
| AC1 | perf: 1,000 item rows through the advance loop; assert each request under subrequest and time budget, counts sum (int) | 4, 7 |
| AC2 | int: invalid row never calls the service (spy), appears in rejected CSV with row number, code, message | 4 |
| AC3 | int: run job twice with the same file and `lock_key` or new job in UPSERT: zero new records (new-job UPSERT part: `import-roundtrip.int.test.ts`); external id unique constraint | 6 |
| AC4 | int: fault injection between claim and finish (throw after service commit, before row DONE); retry yields exactly one record via external id/idempotency (`import-fault.int.test.ts`) | 4 |
| AC5 | int + e2e: ambiguous party name blocks the row; reference map resolves; job proceeds | 6, 8 |
| AC6 | int: user with `import:item` and no `create:item` cannot create an import job (`DATA_EXCHANGE_FORBIDDEN` at job creation, not per-row failures: `import-permissions.int.test.ts`); UPSERT also requires `update:item` | 7 |
| AC7 | int: org A export never contains org B rows; field level permission omits cost fields | 5 |
| AC8 | unit + int: neutralizer on CSV and XLSX output (`=`, `+`, `-`, `@`, tab, CR) | 5, 10 |
| AC9 | int: export CSV, re-import UPSERT, preview shows all UNCHANGED and the execution summary agrees (`import-roundtrip.int.test.ts`, units; the item money-field round trip is not separately covered) | 7 |
| AC10 | int: change mapping after validate, `start` returns `IMPORT_VALIDATION_STALE` (`import-stale.int.test.ts`) | 3, 4 |
| AC11 | unit + int: template with header fingerprint reapplies to a second file | 6 |
| AC12 | int: UPSERT with status, number, cost fields in the file is ignored or rejected by descriptor; assert unchanged in DB | 7 |
| AC13 | unit + e2e: `01/02/2026` with no confirmed format is a blocking question; decimal `1,234` too | 3 |
| AC14 | int: draft sales orders grouped by document key; one bad line rejects whole document | 8 |
| AC15 | int + static: no code path in data-exchange calls post, confirm or receive (grep test of imported service functions) | 8 |
| AC16 | int: balanced file posts through `postOpeningBalances`; unbalanced fails the job whole with no journal | 7 |
| P9-1 | int: journal_entry import creates a DRAFT for a balanced entry (never posted) and refuses an unbalanced entry whole (`import-journal-draft.int.test.ts`); stock adjustment import creates a DRAFT and posts no movement, cost layer or journal line (`import-adjustment-draft.int.test.ts`) | 9 |
| advance boundary | int: 2,001-row export spans two advance steps; file holds header plus every row, checksum present (`export-large.int.test.ts`) | 5 |
| advance boundary, browser | e2e: 2,001-unit export downloaded through the screen holds every row (`data-export-large.e2e.ts`) | 5 |
| AC17 | int: cancel during a multi-chunk job stops after the current chunk (`import-cancel.int.test.ts`) | 4 |
| AC18 | int: set `expires_at` in the past, run cleanup, rows gone, job EXPIRED | 4 |
| AC19 | unit + int: QuickBooks Online chart of accounts fixture | 11 |
| AC20 | unit + int: Zoho Books items and Odoo partners fixtures | 12, 13 |
| AC21 | int: package manifest content and checksums | 14 |
| AC22 | unit: profile lossy mapping yields `COMPAT_*` warnings in preview | 11 |
| AC23 | int + e2e: history shows owner, counts; non owner without manage cannot see | 4 |
| AC24 | int: download without auth 401, other org 404, expired 410 | 5 |
| AC25 | unit: en/ar key parity test; e2e in RTL | every UI phase |
| AC26 | int: forced internal failures return generic message, no stack (`import-error.int.test.ts`) | 4 |
| AC27 | int: second job on same `lock_key` while PROCESSING returns `IMPORT_LOCKED` (`import-lock.int.test.ts`) | 4 |
| AC28 | int: remove permission mid-job, next advance sets PAUSED `PERMISSION_REVOKED` | 4 |
| AC29 | int: 50,000-row CSV export, checksum equals independently computed hash (`export-large.int.test.ts`); Worker-limit part unmeasured | 15 (CSV first in 5 at 5,000) |
| AC30 | CI docs check: PROGRESS.md and REGISTRY row updated in each phase PR (reviewer checklist) | all |

Added with owner decisions (2026-11-28): permission matrix per entity key (`import:<entity>`, `export:<entity>`, with and without the entity write or read permission, phases 1, 4, 7); item SKU and barcode (uniqueness per org, case-insensitive SKU, leading zeros, match order and `IMPORT_MATCH_CONFLICT`, phases 0 and 7); XLSX read and write (phases 2 and 5).

## 3. Fixtures

Check in small synthetic files only (no real customer data). Keep each under 50 KB.
- Parsing: UTF-8 with and without BOM, UTF-16, Windows-1256 Arabic sample, semicolon and tab delimiters, quoted newlines, ragged rows, duplicate headers, blank headers, 10,000 char cell, empty file, header only, XLSX with dates as serials, merged cells, hidden sheets, formulas (cached values), macro workbook (rejected).
- Values: Arabic-Indic digits, `1.234,56`, `1,234.56`, `12/03/2026` ambiguity, ISO dates, boolean words in en and ar, leading zeros, scientific notation, whitespace, non-breaking space.
- Entities: items with categories and units, parties with duplicate names, accounts with parents, payment terms, warehouses and locations, sales order lines grouped by key, purchase order lines, opening balances balanced and unbalanced, opening stock with cost.
- Profiles (from real vendor samples, anonymized, noted in README of the fixture folder with download date and version): QuickBooks Online chart of accounts (verified columns) and products; Zoho Books items and contacts; Odoo partners with External ID and `/id` columns; Odoo order with one2many continuation rows; QuickBooks Online IIF sample (phase 11 optional).
- Security: formula payloads, zip bomb (small crafted high-ratio file), path-like file names, oversized column counts.

## 4. Security and robustness tests

- Tenant isolation matrix for each endpoint and each repository function: other org gets 404 and zero rows.
- Permission matrix: role x endpoint x entity, including field level.
- Fuzz: random bytes and mutated fixtures through the CSV and XLSX readers must return `IMPORT_FILE_UNREADABLE` or a result, never throw, never exceed limits.
- Limits: rows, columns, cell size, request body, open jobs, concurrent exports.
- No secret in logs: assert logger output for a job contains no row values.
- Import history filters live in the URL (#951): a link with `?status=...` opens filtered, a reload keeps it, clear removes it, an unknown value is dropped (unit `history-filters-model.test.ts`, e2e `data-import-history-filters`).

## 5. Gates

A phase merges only when: typecheck, lint, unit, integration, e2e (where UI) are green in CI; ACs mapped to the phase pass; PROGRESS.md and REGISTRY updated; migrations append only; docs in en and ar parity for strings.
