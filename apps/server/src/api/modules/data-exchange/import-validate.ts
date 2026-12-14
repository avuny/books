import { applyMapping, majorToMinorText, type ImportMode, type ImportRowAction, type MappingDefinition, type RowIssue } from "@avuny/contracts"
import type { EntityDescriptor } from "./descriptors/types.js"
import { coerceTypedCells } from "./descriptors/make.js"
import { pickMatch } from "./match-keys.js"
import { resolveReference, type ReferenceIndex } from "./reference-resolve.js"
import { UPDATABLE } from "./update-fields.js"

export interface ValidateRowArgs {
  descriptor: EntityDescriptor
  mapping: MappingDefinition
  headers: readonly string[]
  cells: readonly string[]
  mode: ImportMode
  /** Natural keys already used by earlier rows of this job. The caller adds the key of each valid row. */
  seenKeys: ReadonlySet<string>
  /** Natural keys that exist in the organization (loaded by the caller for the whole job). */
  existingKeys: ReadonlySet<string>
  currencyExponent?: number
  /** Lookup tables per target entity key. A reference field without an index keeps its value as is (ids only). */
  /** External ids (any source system) of this entity to record ids. A hit makes the row an update of that record. */
  /** Match key (`sku:x`, `barcode:y`, `name:z`) to record id, for entities with several match keys. */
  matchIds?: ReadonlyMap<string, string>
  /**
   * Updatable field values of existing records, keyed by natural key and every match key. When set,
   * a matched row whose mapped update input equals the stored values counts as UNCHANGED (AC9)
   * instead of UPDATE. Values compare as strings: a representation mismatch (a decimal read as a
   * string against a number input) counts as changed, so a doubtful row stays an update.
   */
  existingValues?: ReadonlyMap<string, Record<string, unknown>>
  externalIds?: ReadonlyMap<string, readonly string[]>
  referenceIndexes?: Readonly<Record<string, ReferenceIndex>>
}

/** Steps whose output is already canonical decimal text ("1234.5", dot separator), so the boundary must not reparse it with the file's separators. */
const CANONICAL_NUMBER_STEPS = new Set(["toDecimal", "scale", "roundTo", "abs", "negate"])

/**
 * Money import boundary (owner decision 2026-12-01): the file carries major currency units, rows are stored in
 * minor units. A rule that already converts with an explicit toMinorUnits step is left alone, so mappings saved
 * before this rule never convert twice. The mapping says which unit its file holds (`format.moneyUnit`):
 * "major" converts, "minor" keeps the value. A mapping without the setting predates this rule: it is read as
 * before (minor) and every money value carries a warning, so its meaning never changes silently. The unit is
 * never guessed from the size of a number.
 */
export function convertMoneyFields(
  descriptor: EntityDescriptor,
  mapping: MappingDefinition,
  input: Record<string, unknown>,
  exponent: number,
  issues: RowIssue[]
): void {
  for (const target of descriptor.targets) {
    if (!target.money) continue
    const raw = input[target.key]
    if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) continue
    const rule = [...mapping.rules].reverse().find((r) => r.target === target.key)
    if (rule?.steps.some((st) => st.fn === "toMinorUnits")) continue
    const unit = mapping.format.moneyUnit
    if (unit === "minor") continue
    if (!unit) {
      issues.push({ field: target.key, code: "IMPORT_MONEY_LEGACY_UNITS", severity: "warning" })
      continue
    }
    const canonical = rule?.steps.some((st) => CANONICAL_NUMBER_STEPS.has(st.fn)) ?? false
    const fmt = canonical ? { decimalSeparator: "." as const, thousands: "" as const } : { decimalSeparator: mapping.format.decimalSeparator, thousands: mapping.format.thousands }
    const res = majorToMinorText(String(raw), target.money, exponent, fmt)
    if (!res.ok) {
      issues.push({ field: target.key, code: "IMPORT_NUMBER_INVALID", severity: "error", params: { fn: "money" } })
      continue
    }
    input[target.key] = res.value
    if (res.rounded) issues.push({ field: target.key, code: "IMPORT_MONEY_ROUNDED", severity: "warning" })
  }
}

export interface ValidatedRow {
  input: Record<string, unknown>
  action: ImportRowAction
  issues: RowIssue[]
  key: string
}

/**
 * Pure per-row validation: mapping, descriptor schema, duplicate in file, duplicate in database.
 * Layers 5 to 7 and 9 of import.md. Reference and business layers come with later phases.
 */
export function validateRow(a: ValidateRowArgs): ValidatedRow {
  const mapped = applyMapping(a.mapping, a.headers, a.cells, { currencyExponent: a.currencyExponent ?? 2 })
  // In the update modes a blank required cell is not an error: blank means keep the existing
  // value. A row that turns out to be a create still rejects on the create schema below.
  // Document entities stay strict: their rows are creates only.
  const issues: RowIssue[] = a.mode !== "CREATE_ONLY" && !a.descriptor.group
    ? mapped.issues.filter((i) => i.code !== "IMPORT_REQUIRED_EMPTY")
    : [...mapped.issues]
  const input: Record<string, unknown> = {}
  // Blank cells never reach the input: on update a blank leaves the existing value unchanged
  // (pickUpdatable), and an import never erases data, so the create-schema validation below must
  // not fail an UPDATE row for a required field the file leaves blank.
  for (const [k, v] of Object.entries(mapped.output)) if (v !== undefined && v !== null && !(typeof v === "string" && v.trim() === "")) input[k] = v
  coerceTypedCells(a.descriptor.targets, input)
  convertMoneyFields(a.descriptor, a.mapping, input, a.currencyExponent ?? 2, issues)
  let key = a.descriptor.keyOf(input)
  const reject = (): ValidatedRow => ({ input, action: "REJECT", issues, key })

  if (issues.some((i) => i.severity === "error")) return reject()

  for (const ref of a.descriptor.references ?? []) {
    const index = a.referenceIndexes?.[ref.entity]
    const raw = input[ref.field]
    if (!index || raw == null || (typeof raw === "string" && raw.trim() === "")) continue
    const res = resolveReference(String(raw), index)
    if (res.status === "resolved") {
      input[ref.field] = res.id
      if (res.by === "name") issues.push({ field: ref.field, code: "IMPORT_REF_BY_NAME", severity: "warning" })
    } else {
      issues.push({
        field: ref.field,
        code: res.status === "missing" ? "IMPORT_REF_MISSING" : "IMPORT_REF_AMBIGUOUS",
        severity: "error",
        params: { entity: ref.entity, value: String(raw), ...(res.status === "ambiguous" ? { matches: res.matches } : {}) },
      })
    }
  }
  if (issues.some((i) => i.severity === "error")) return reject()

  key = a.descriptor.keyOf(input)

  if (a.descriptor.group) {
    // A document: rows are creates only, so they take the full create schema. The first valid row
    // of a key leads, later rows are its lines. The source document number is the external id, so a
    // document that was imported before is refused (rerun safe).
    const checked = a.descriptor.validate(input)
    if (!checked.ok) {
      for (const i of checked.issues) {
        issues.push({ field: i.field || null, code: "IMPORT_FIELD_INVALID", severity: "error", params: { message: i.message } })
      }
      return reject()
    }
    const docHits = a.externalIds?.get(key) ?? a.externalIds?.get(String(input.documentKey ?? "").trim()) ?? []
    if (docHits.length > 0) {
      issues.push({ field: "documentKey", code: "IMPORT_DUPLICATE_EXISTING", severity: "error" })
      return reject()
    }
    return { input, action: a.seenKeys.has(key) ? "SKIP" : "CREATE", issues, key }
  }

  if (a.seenKeys.has(key)) {
    issues.push({ field: null, code: "IMPORT_DUPLICATE_IN_FILE", severity: "error" })
    return reject()
  }
  const extId = typeof input.externalId === "string" ? input.externalId.trim() : ""
  const extHits = extId ? (a.externalIds?.get(extId) ?? []) : []
  if (extHits.length > 1) {
    issues.push({ field: "externalId", code: "IMPORT_REF_AMBIGUOUS", severity: "error", params: { entity: a.descriptor.key, value: extId, matches: extHits.length } })
    return reject()
  }
  let exists = a.existingKeys.has(key) || extHits.length === 1
  const matchKeys = a.descriptor.matchKeys?.(input)
  if (matchKeys && a.matchIds && extHits.length === 0) {
    const m = pickMatch(matchKeys, a.matchIds)
    if (m.kind === "conflict") {
      issues.push({ field: null, code: "IMPORT_MATCH_CONFLICT", severity: "error", params: { matches: m.ids.length } })
      return reject()
    }
    exists = m.kind === "one"
  }
  if (exists && a.mode === "CREATE_ONLY") {
    issues.push({ field: null, code: "IMPORT_DUPLICATE_EXISTING", severity: "error" })
    return reject()
  }
  if (!exists && a.mode === "UPDATE_ONLY") {
    issues.push({ field: null, code: "IMPORT_NOT_FOUND", severity: "error" })
    return reject()
  }
  // The row kind decides the schema: a create takes the module create schema, an update its
  // all-optional shape (a blank cell keeps the existing value, so required create fields may be
  // absent). Validating here, after the mode checks, also keeps a duplicate or not-found report
  // ahead of field detail the row never reaches.
  let action: ImportRowAction = exists ? "UPDATE" : "CREATE"
  if (action === "UPDATE" && a.existingValues) {
    // A no-change update is counted as "unchanged", not "updated" (import.md "Upsert update rules").
    // The comparison covers exactly the fields the write would touch (`pickUpdatable`: updatable,
    // mapped and not blank), so an untouched field can never make a row look changed.
    const stored = [key, ...(matchKeys ?? [])].map((k) => a.existingValues!.get(k)).find((v) => v !== undefined)
    if (stored) {
      const changed = (UPDATABLE[a.descriptor.key] ?? []).some((f) => {
        const v = input[f]
        if (v === undefined || v === null || (typeof v === "string" && v.trim() === "")) return false
        const cur = stored[f]
        return String(v) !== (cur === null || cur === undefined ? "" : String(cur))
      })
      if (!changed) action = "UNCHANGED"
    }
  }
  const checked = (action === "UPDATE" || action === "UNCHANGED") && a.descriptor.validateUpdate ? a.descriptor.validateUpdate(input) : a.descriptor.validate(input)
  if (!checked.ok) {
    for (const i of checked.issues) {
      issues.push({ field: i.field || null, code: "IMPORT_FIELD_INVALID", severity: "error", params: { message: i.message } })
    }
    return reject()
  }
  return { input, action, issues, key }
}
