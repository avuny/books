import { detectDateFormat, type DataExchangeEntityDto, type ImportAnalysis, type SuggestImportMappingResponse } from "@avuny/contracts"

export type FieldDto = DataExchangeEntityDto["fields"][number]

export interface Pick {
  column: string
  confidence: number
  confirmed: boolean
  dateFormat?: string
}
export type Picks = Record<string, Pick>

export interface NumberOptions {
  decimalSeparator: "." | ","
  thousands: "," | "." | " " | ""
}

/** Importable fields, required ones first, descriptor order otherwise. */
export function mappableFields(fields: readonly FieldDto[]): FieldDto[] {
  const list = fields.filter((f) => f.importable)
  return [...list.filter((f) => f.required), ...list.filter((f) => !f.required)]
}

/** Column values of the sample rows, for date format detection. */
export function columnSamples(analysis: ImportAnalysis, column: string): string[] {
  const i = analysis.headers.findIndex((h) => h.trim() === column.trim())
  return i < 0 ? [] : analysis.sampleRows.map((r) => r[i] ?? "")
}

export type DateState = { kind: "none" } | { kind: "ok"; format: string } | { kind: "ambiguous"; formats: string[] }

/** R13: a date column needs a confirmed format when more than one reads it differently. */
export function dateState(analysis: ImportAnalysis, column: string): DateState {
  const d = detectDateFormat(columnSamples(analysis, column))
  if (d.matching.length === 0) return { kind: "none" }
  return d.ambiguous ? { kind: "ambiguous", formats: d.matching } : { kind: "ok", format: d.matching[0]! }
}

export function picksFromSuggestion(s: SuggestImportMappingResponse, analysis: ImportAnalysis, fields: readonly FieldDto[]): Picks {
  const picks: Picks = {}
  for (const r of s.rules) {
    const f = fields.find((x) => x.key === r.target)
    const pick: Pick = { column: r.column, confidence: r.confidence, confirmed: r.confirmed }
    if (f?.type === "date") {
      const st = dateState(analysis, r.column)
      if (st.kind === "ok") pick.dateFormat = st.format
    }
    picks[r.target] = pick
  }
  return picks
}

/** What blocks saving in the UI itself: unconfirmed matches, undecided date formats. */
export function blockers(picks: Picks, fields: readonly FieldDto[], analysis: ImportAnalysis): string[] {
  const out: string[] = []
  for (const f of fields) {
    const p = picks[f.key]
    if (!p || !p.column) continue
    if (p.confidence < 90 && !p.confirmed) out.push(f.key)
    else if (f.type === "date" && !p.dateFormat) out.push(f.key)
  }
  return out.filter((k, i) => out.indexOf(k) === i && analysis.headers.length > 0)
}

const STEP_BY_TYPE: Record<string, (p: Pick) => { fn: string; args?: Record<string, unknown> }[]> = {
  integer: () => [{ fn: "toInt" }],
  decimal: () => [{ fn: "toDecimal" }],
  boolean: () => [{ fn: "toBool" }],
  date: (p) => [{ fn: "toDate", args: { formats: [p.dateFormat ?? "YYYY-MM-DD"] } }],
}

export function buildMappingDefinition(
  entity: string,
  fields: readonly FieldDto[],
  picks: Picks,
  num: NumberOptions
): Record<string, unknown> {
  const rules = fields.flatMap((f) => {
    const p = picks[f.key]
    if (!p || !p.column) return []
    return [
      {
        target: f.key,
        from: { column: p.column },
        steps: STEP_BY_TYPE[f.type]?.(p) ?? [],
        onEmpty: f.required ? "error" : "ignore",
        confidence: p.confidence,
        confirmed: p.confirmed,
      },
    ]
  })
  const dateFormats = Object.fromEntries(
    fields.flatMap((f) => (f.type === "date" && picks[f.key]?.column && picks[f.key]?.dateFormat ? [[f.key, picks[f.key]!.dateFormat!]] : []))
  )
  return {
    version: 0,
    entity,
    source: { system: "generic" },
    format: { dateFormats, decimalSeparator: num.decimalSeparator, thousands: num.thousands, trim: true },
    rules,
    valueMaps: {},
    defaults: {},
  }
}

/** Picks and number options of a saved definition, for the columns that exist in this file. */
export function picksFromDefinition(
  def: Record<string, unknown>,
  analysis: ImportAnalysis,
  fields: readonly FieldDto[]
): { picks: Picks; num: NumberOptions } {
  const headers = new Set(analysis.headers.map((h) => h.trim()))
  const format = (def.format ?? {}) as { dateFormats?: Record<string, string>; decimalSeparator?: string; thousands?: string }
  const picks: Picks = {}
  for (const r of (Array.isArray(def.rules) ? def.rules : []) as { target?: string; from?: { column?: string }; confidence?: number }[]) {
    const column = r.from?.column?.trim()
    if (!r.target || !column || !headers.has(column) || !fields.some((f) => f.key === r.target && f.importable)) continue
    const f = fields.find((x) => x.key === r.target)
    const pick: Pick = { column, confidence: 100, confirmed: true }
    if (f?.type === "date") pick.dateFormat = format.dateFormats?.[r.target] ?? (() => {
      const st = dateState(analysis, column)
      return st.kind === "ok" ? st.format : undefined
    })()
    picks[r.target] = pick
  }
  const decimal = format.decimalSeparator === "," ? "," : "."
  const thousands = ([",", ".", " ", ""] as const).find((x) => x === format.thousands) ?? ","
  return { picks, num: { decimalSeparator: decimal, thousands } }
}
