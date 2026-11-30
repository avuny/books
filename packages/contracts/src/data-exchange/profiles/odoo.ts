import type { CompatibilityProfile, CompatWarning } from "./types.js"

const READ = "2026-11-30"
const SRC = "https://www.odoo.com/documentation/19.0/applications/essentials/export_import_data.html"

/**
 * Odoo 19.0 import mechanics, from Odoo's "Export and import data" page. The page documents HOW
 * files are shaped (External ID column, `Field/External ID` and `Field/Database ID` suffixes,
 * comma-joined many2many cells, one2many continuation rows, ISO dates). It does not list model
 * field names for partners, products or accounts, so only the header texts its own examples show
 * are marked as seen (`External ID`, `Name`, `Is a Company`, `Related Company/External ID`).
 */
export const ODOO_PROFILE: CompatibilityProfile = {
  system: "odoo",
  edition: "Odoo 19.0 documentation (17 and 18 not checked separately)",
  version: "19.0",
  verifiedOn: READ,
  fixtureOrigin: "synthetic-from-documentation",
  sources: [{ title: "Export and import data (Odoo 19.0)", url: SRC, readOn: READ }],
  entities: {
    customer: {
      supportLevel: "BEST_EFFORT",
      fields: [
        { name: "External ID", target: "externalId", headerSeen: "sample", note: "Documented example header" },
        { name: "Name", target: "displayName", required: true, headerSeen: "sample" },
        { name: "Is a Company", target: null, headerSeen: "sample", note: "Documented example; True or False" },
        { name: "Related Company/External ID", target: null, headerSeen: "sample", note: "Link to a company by its External ID" },
      ],
      limits: ["External IDs must be unique across all records of all objects; prefix them with the source name", "Two records with the same External ID conflict"],
      notes: ["Customer and supplier flags, tax number and address column names are not on the page read; they need a real Odoo template or database export."],
    },
    vendor: { supportLevel: "BEST_EFFORT", fields: [], limits: [], notes: ["Same partner model as customers; supplier markers are version specific and not documented on the page read."] },
    item: { supportLevel: "BEST_EFFORT", fields: [], limits: [], notes: ["Product column names are not on the page read. Categories can be matched by name or External ID; duplicate child names link to the first match, so use the External ID."] },
    accounting: { supportLevel: "BEST_EFFORT", fields: [], limits: [], notes: ["Accounting import needs journal, company and fiscal localization; not documented on the page read."] },
    sales_order: { supportLevel: "PARTIAL", fields: [], limits: ["One row per order line: the first line shares the row with the order, later lines leave the order columns empty"], notes: [] },
    purchase_order: { supportLevel: "PARTIAL", fields: [], limits: ["Same one2many layout as sales orders"], notes: [] },
  },
}

const w = (code: CompatWarning["code"], field: string, message: string): CompatWarning => ({ code, field, message })

/** Prefix that Odoo's page recommends for External IDs (the source application or table name). */
export const ODOO_EXTERNAL_ID_PREFIX = "avuny"

/** Our id as an External ID Odoo can take back later (re-import updates instead of duplicating). */
export const odooExternalId = (entity: string, id: string): string => `${ODOO_EXTERNAL_ID_PREFIX}:${entity}:${id}`

export interface OdooHeader {
  /** The field part, trimmed. */
  field: string
  /** How a relation cell is read, from the suffix. `name` when there is none. */
  by: "name" | "external-id" | "database-id"
}

/** Splits `Country/External ID`, `Country/Database ID`, `Field / ID` and plain headers. */
export function parseOdooHeader(header: string): OdooHeader {
  const m = /^(.*?)\s*\/\s*(external id|database id|id)\s*$/i.exec(header.trim())
  if (!m) return { field: header.trim(), by: "name" }
  const kind = m[2]!.toLowerCase()
  return { field: m[1]!.trim(), by: kind === "database id" ? "database-id" : "external-id" }
}

/** Many2many cell: values separated by a comma, no spaces. Spaces around values are tolerated and trimmed. */
export const splitOdooMany2many = (cell: string): string[] => cell.split(",").map((v) => v.trim()).filter((v) => v !== "")

/**
 * Odoo one2many files leave the order columns empty on continuation rows. This fills the key column
 * down so each line row carries its order key, ready for the grouped document engine. A continuation
 * row that carries any other order column is reported, because Odoo says those must be empty.
 */
export function fillDownOrderKey(
  rows: readonly Record<string, string>[],
  keyColumn: string,
  orderColumns: readonly string[]
): { rows: Record<string, string>[]; warnings: CompatWarning[] } {
  const out: Record<string, string>[] = []
  const warnings: CompatWarning[] = []
  let current = ""
  rows.forEach((row, i) => {
    const key = (row[keyColumn] ?? "").trim()
    if (key !== "") {
      current = key
      out.push({ ...row })
      return
    }
    if (current === "") {
      warnings.push(w("COMPAT_RECORD_OMITTED", keyColumn, `Row ${i + 1} is a continuation row with no order before it`))
      return
    }
    const extra = orderColumns.filter((c) => c !== keyColumn && (row[c] ?? "").trim() !== "")
    if (extra.length > 0) warnings.push(w("COMPAT_VALUE_APPROXIMATED", extra[0]!, `Row ${i + 1} continues order ${current} but fills order columns (${extra.join(", ")}); the order's own values are used`))
    out.push({ ...row, [keyColumn]: current })
  })
  return { rows: out, warnings }
}

/** Reports External IDs used twice in one file (Odoo conflicts on them) and ones with no prefix. */
export function checkOdooExternalIds(ids: readonly string[]): CompatWarning[] {
  const out: CompatWarning[] = []
  const seen = new Set<string>()
  for (const id of ids) {
    if (id === "") continue
    if (seen.has(id)) out.push(w("COMPAT_VALUE_APPROXIMATED", "External ID", `External ID ${id} is used twice; Odoo reports a conflict`))
    seen.add(id)
    if (/^\d+$/.test(id)) out.push(w("COMPAT_VALUE_APPROXIMATED", "External ID", `External ID ${id} has no prefix; Odoo advises prefixing with the source name so ids do not clash across objects`))
  }
  return out
}
