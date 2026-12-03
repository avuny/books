# Import / export data platform

| | |
|---|---|
| Status | proposed (specification only, no code written) |
| Written | 2026-11-28 by Avuny-Bot-001 |
| Implementer | Avuny-Bot-004 (Bot-001 reviews its PRs) |
| Tracking issue | see [PROGRESS.md](./PROGRESS.md) |

A reusable data exchange platform for the ERP: import and export of master data, documents and opening balances, with field mapping, reference resolution, validation, staging, jobs and compatibility profiles for QuickBooks Online, Zoho Books and Odoo.

This folder is written so a coding agent can implement one phase without redoing the repository analysis. Read in this order.

## Reading order for the implementing agent

1. `AGENTS.md`, `.agents/rules/*`, then this README and [SPEC.md](./SPEC.md) (goals, decisions D1 to D14, rules R1 to R40, acceptance criteria AC1 to AC30).
2. [ANALYSIS.md](./ANALYSIS.md): what exists, what is missing, what to reuse, refactor or create. Facts here were read from the repo on 2026-11-28 (dev after PR #129).
3. [entity-matrix.md](./entity-matrix.md): which entity may be imported or exported, how, and why.
4. The document for the area you are building:

| Area | File |
|---|---|
| Shared design, jobs, storage, Worker limits | [architecture.md](./architecture.md) |
| Import wizard, validation, staging, results | [import.md](./import.md) |
| Export wizard, formats, packages | [export.md](./export.md) |
| Mapping and transformation engine, templates, reference resolution | [field-mapping.md](./field-mapping.md) |
| QuickBooks Online, Zoho Books, Odoo profiles and round trips | [interoperability.md](./interoperability.md) |
| Permissions, file safety, isolation, audit | [security.md](./security.md) |
| Tables, API contracts, error codes | [data-and-api.md](./data-and-api.md) |
| Tests and acceptance mapping | [TEST-PLAN.md](./TEST-PLAN.md) |
| Phases, dependencies, per-phase acceptance | [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) |
| Status of each phase (update as you go) | [PROGRESS.md](./PROGRESS.md) |

5. Then the section for your phase in IMPLEMENTATION-PLAN.md. Do not start a phase whose dependencies are not done.

## The short version

- Import and export are one platform with two pipelines and a shared "entity descriptor" registry in `packages/contracts`. The descriptor says, per entity, the natural keys, the importable fields, the service to call, the dependencies and the permissions.
- Imports never write tables. Each row goes through the same module service the API uses, as the importing user, inside one transaction per row (or per document). That keeps permissions, validation, numbering, costing and accounting intact.
- Files are parsed in the browser for the first release (the Worker has tight CPU and subrequest limits). The server receives rows, stages them in Postgres, validates, previews, then executes in small chunks driven by the client and by background continuation.
- Today the repo has no SKU or barcode on items (the owner approved adding both in phase 0), no external id on any record, no tax rate master, no multi-currency, and no way to create an invoice or bill without its delivery or receipt lines. These facts shape what can be imported (see ANALYSIS.md section 3 and entity-matrix.md).
- Compatibility with QuickBooks Online, Zoho Books and Odoo is delivered as versioned profiles (data) plus three small adapters for structural differences, verified against sample files. Direct API integration is deferred.

## MVP versus later

MVP (phases 0 to 7): generic CSV and XLSX import and export, mapping with saved templates, validation, preview, execution for master data (units, categories, payment terms, accounts, warehouses, locations, items, parties) and opening balances, CSV, XLSX and JSON export of every exportable entity, job history and error reports.
Later: draft documents (8), accounting and inventory workflows (9), advanced XLSX (10), QuickBooks Online (11), Zoho Books (12), Odoo (13), migration packages (14), hardening, scheduled exports, queues (15).

## Hard rules for this folder

- Specification only. The author of these docs changed no application code, migration, config or manifest.
- Bots are named by number only. Do not write tool or vendor names for the bots in repo docs.
- Facts from the products' official documentation are marked **verified** with the source and date. Anything else is marked **unverified** and must be checked against a real sample file before the profile claims support.
