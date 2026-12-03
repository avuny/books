# Field mapping and transformation engine

Shared by import and export. Code location: `packages/contracts/src/data-exchange/mapping/` and `transforms/` (pure, no I/O, runs in the browser and on the server with identical results, R21).

## 1. Model

```ts
type MappingDefinition = {
  version: number                      // increments on any change
  entity: EntityKey
  source: { system: "generic"|"layout_1"|"layout_2"|"layout_3"; profile?: string; profileVersion?: string }
  format: { dateFormats: Record<field, string>; decimalSeparator: "." | ","; thousands: "," | "." | " " | ""; trim: boolean }
  rules: MappingRule[]                 // one per destination field (or group)
  valueMaps: Record<string, ValueMap>  // named, reusable inside rules
  referenceMaps: Record<field, RefMapping>
  defaults: Record<field, JsonValue>
}
type MappingRule = {
  target: string                       // descriptor field key
  from: SourceExpr                     // see below
  steps: TransformStep[]               // applied in order
  onEmpty: "ignore" | "null" | "default" | "error"
  confidence?: number; confirmed?: boolean
}
type SourceExpr =
  | { column: string }                           // header text, trimmed, case preserved
  | { columns: string[] }                        // for combine
  | { constant: JsonValue }                      // static default
  | { when: Condition; then: SourceExpr; else?: SourceExpr }   // conditional
type TransformStep = { fn: TransformName; args?: Record<string, JsonValue> }
```

A mapping definition is plain JSON, validated by a zod schema in contracts, stored in `mapping_templates.definition` and copied into `import_jobs.mapping`. Row output is a JSON object that must pass the descriptor's contract schema.

## 2. Transform catalog (all pure)

| Group | Functions |
|---|---|
| Text | `trim`, `collapseSpaces`, `upper`, `lower`, `title`, `stripDiacritics` (off by default, never for Arabic), `normalizeArabicDigits` (convert Arabic-Indic digits to ASCII), `normalizeIdentifier` (remove spaces, dashes, apply case), `substring`, `replace` (literal only, no regex from users in MVP), `prefix`, `suffix` |
| Combine and split | `concat` (columns, separator), `splitTake` (separator, index), `splitToList` (for roles, tags), `pathSplit` (`A:B:C` to path array) |
| Numbers | `toInt`, `toDecimal` (decimal and thousand separators, parentheses negative, trailing minus, currency symbols stripped), `toMinorUnits` (exact, half up, exponent from org currency), `toBps` (percent to basis points, for tax and discount), `abs`, `negate`, `scale` (multiply by decimal), `roundTo` |
| Dates | `toDate` (explicit format list, Excel serial support, 2-digit year rule shown), `toDateTime`, `addDays`, `dateParts` (for fiscal logic). No "now". |
| Boolean | `toBool` (true set and false set configurable: yes/no, y/n, 1/0, true/false, Arabic equivalents) |
| Enum and status | `valueMap` (named map, default behavior: error, keep, or fallback), `statusMap` (a valueMap used for document statuses) |
| Reference | `resolveRef` (entity, strategies; never inline in the pure engine: the engine emits a `RefRequest`, the resolver fills it, see section 5) |
| Units | `convertUnit` (from unit, to unit, factor from the item's unit collection; resolved with the resolver, never a hard coded table) |
| Currency | `assertCurrency` (must equal org currency or blank). `convertCurrency` is not provided (no exchange rates, G5). |
| Conditional | `when` expressions: `eq`, `neq`, `in`, `empty`, `notEmpty`, `matches` (prefix, suffix, contains only), `and`, `or`, `not` over source columns or earlier outputs |
| Custom fields | Unmapped columns can be kept as `extras` when the descriptor allows (`notes` append with `Header: value` lines) or dropped with a warning. Entities without `extras` support drop with warning `IMPORT_COLUMN_DROPPED` (R32). |
| Nested | `groupBy` (document key columns) builds header plus `lines[]` for `rowShape: document`; child rows for party contacts (`email_1`, `email_2` or repeated rows). |

No user supplied code or expressions beyond this catalog (no eval, no regex from the template in MVP). New functions are added in code with tests.

## 3. Automatic mapping

Order of matching for each destination field against each unused source header (normalize: trim, lower, strip BOM, collapse spaces, replace `_ - .` with space, remove diacritics for Latin only):
1. Exact match to field key or label: confidence 100.
2. Profile name (for QuickBooks Online, Zoho Books, Odoo headers from the profile's `externalNames`, verified lists only): 95.
3. Alias from descriptor `aliases` (en and ar): 90.
4. Case-insensitive and punctuation-insensitive equality with label or alias: 90.
5. Token overlap and edit distance on labels and aliases: 60 to 80 (only above threshold 0.75).
6. Type compatibility and sample values only (for example a column of 3-letter uppercase codes for `currency`): 40, shown as hint, never auto applied.
Ambiguity: if two destination fields tie (for example `Name` for item and for category), confidence is capped at 60 and the user must confirm. If two source columns match one destination, the higher wins and the other is flagged. Auto mapping never maps one source to two destinations.
Manual mapping: searchable dropdown of destination fields grouped Required, Optional, Reference. Already mapped destinations show where from. Incompatible pairs (decimal column to enum) are disabled with a tooltip. "Skip column" is explicit and remembered in the template.

## 4. Templates

Table `mapping_templates` (data-and-api.md). Fields: name, kind (IMPORT or EXPORT), entity, source system and profile version, format hints, `definition` JSON, `header_fingerprint` (hash of sorted normalized headers for matching), visibility (`PRIVATE`, `ORG`), owner, version number, `archived`.
Operations: create from the current job ("Save as template"), edit (creates a new version number; jobs keep the version they used), duplicate, rename, archive, export as JSON (`.avuny-mapping.json`), import from JSON (validated, sanitized, never executed code), share within the org (visibility ORG).
Versioning: a template has `version`; `import_jobs.template_id` and `template_version` are stored. Editing a shared template does not change running or finished jobs.
System templates: shipped from profiles (read only, visibility `SYSTEM`, derived from code, not rows). Company templates: `ORG`. User templates: `PRIVATE`.
Matching on upload: when the header fingerprint of the new file equals or is within 2 headers of a saved template's fingerprint, the wizard offers it with the differences listed.
Permissions: templates have no permission of their own: using, creating and editing a template for entity E needs `import:E` (import) or `export:E` (export); PRIVATE ones are visible to the owner, ORG ones to all holders of the key; delete archives (soft) when jobs reference it.

## 5. Reference resolution engine (server)

Input: the set of `RefRequest { entity, strategy list, values[] }` from a validated page of rows. Resolution is batch based (one query per entity per strategy per page, never per row).
Strategies, in the order the user chose (default per entity in the descriptor): `externalId` (table lookup by source system), `code` (account code, warehouse code, location full code, payment term code), `uniqueName` (case-insensitive trimmed exact, only if the DB shows exactly one), `composite` (for example location path within a warehouse, category path from root), `internalId` (only when the template says the file carries our UUIDs, which occurs for our own round trip exports, and only after checking the id belongs to the org).
Results per value: MATCHED(id), AMBIGUOUS(ids with labels), MISSING, CREATE_PLANNED (create-missing and the entity supports create), JOB_LOCAL(rowNo) when an earlier row of this job creates it (R18).
Ambiguous and missing are shown in step 8 with counts and examples; the user picks a record or a rule for each distinct source value (a "reference map": source value to record id), stored in `import_jobs.reference_maps` and optionally saved into the template. Reference maps are never applied to values the user did not map.
Create-missing: allowed only for entities with `createMissing: true` in the descriptor and only with required fields available from the same file or defaults: categories and units (name only), parties (display name plus role), warehouses and locations no (they need structure), accounts no, items no. This avoids creating half valid master data.
Order and cycles: a package orders entities by `dependsOn`. Within an entity, rows with a parent reference to another row of the file are processed parent first by topological sort; a cycle gives `IMPORT_PARENT_CYCLE` listing the rows.
Tax and account mapping: tax code values map to basis points through a value map in the template (`taxCode -> {bps}`); account codes resolve by `code` strategy against `accounts`. A tax code with no map entry is an `IMPORT_REF_MISSING` row error (never assume 0).

## 6. Update protection

The descriptor `updatable` list is the only way to update. The engine refuses (at mapping validation, not row time) any rule whose target is not importable, and any `UPDATE`/`UPSERT` option set that includes a field outside `updatable`. Protected examples: `status`, `number`, `journalEntryId`, `postedAt`, cost and valuation fields once stock exists, `systemKey`, account `type`, document totals.

## 7. Storage and execution summary

Template and mapping validation: zod plus semantic checks (targets exist and are importable, required fields covered, no duplicate targets, steps type check: each step's input type matches the previous output type; reference rules only on `ref` fields).
Execution: `applyMapping(definition, sourceRow, context) -> { output, issues, refRequests }`. `context` contains org currency exponent, locale and the resolved reference tables for the page. The browser runs it for previews on at most 200 rows; the server runs it for staging all rows (in chunks of 500 rows per request, CPU light because the functions are pure and bounded).
