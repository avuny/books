import { applyMapping, type ImportMode, type ImportRowAction, type MappingDefinition, type RowIssue } from "@avuny/contracts"
import type { EntityDescriptor } from "./descriptors/types.js"
import { pickMatch } from "./match-keys.js"
import { resolveReference, type ReferenceIndex } from "./reference-resolve.js"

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
  externalIds?: ReadonlyMap<string, readonly string[]>
  referenceIndexes?: Readonly<Record<string, ReferenceIndex>>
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
  const issues: RowIssue[] = [...mapped.issues]
  const input: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(mapped.output)) if (v !== undefined) input[k] = v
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
  const checked = a.descriptor.validate(input)
  if (!checked.ok) {
    for (const i of checked.issues) {
      issues.push({ field: i.field || null, code: "IMPORT_FIELD_INVALID", severity: "error", params: { message: i.message } })
    }
    return reject()
  }

  if (a.descriptor.group) {
    // A document: the first valid row of a key leads, later rows are its lines. The source document
    // number is the external id, so a document that was imported before is refused (rerun safe).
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
  return { input, action: exists ? "UPDATE" : "CREATE", issues, key }
}
