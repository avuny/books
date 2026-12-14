# ADR: CSV and XLSX parsing for data import

Status: proposed in PR for #135 (phase 2). Plan: docs/modules/import-export/IMPLEMENTATION-PLAN.md, section "XLSX library".

## Decision
- CSV: a small reader in the repo (`apps/web/src/features/data-exchange-module/parser/csv.ts`). RFC 4180 quoting, CRLF/LF/CR, limits enforced while reading.
- Encoding: `TextDecoder` (BOM, strict UTF-8, then a user choice; Windows-1256 offered for Arabic).
- XLSX read: `read-excel-file` (MIT), browser build, version ^9.3.20. The plan names this package.
- XLSX write (phase 5) and ZIP (`fflate`) are not added in this phase.

## Why
- No CSV dependency: the reader is about 70 lines, has no Node APIs, and stops early on hostile input (rows, columns, cell length).
- `read-excel-file` runs in the browser, is MIT licensed, and returns sheets and typed cells (dates become `Date`, converted to ISO dates here; text cells keep leading zeros).

## Limits (security.md section 3)
500 rows per page, 5,000 rows, 200 columns, 10,000 characters per cell, 5 MB file read into memory. The server enforces rows per page, total rows, columns and cell length again.

## Open items
- XLSX zip bomb handling and size limits on unpacked content wait for phase 10. Until then the 5 MB file cap bounds the input.
- Reviewer: the new dependency is `read-excel-file` only. Any other library needs a comment on #131.
