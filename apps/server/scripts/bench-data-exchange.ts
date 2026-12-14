/**
 * Local CPU timing of the pure per-batch work of import and export (free-plan budget, see
 * docs/modules/import-export/free-plan.md). Run: npx tsx scripts/bench-data-exchange.ts
 *
 * HONEST LIMITS: this measures Node on a developer or CI machine with process.cpuUsage(). It is NOT a
 * Workers measurement. Workers CPU time differs (different CPU, V8 isolates, cold start, and DB driver
 * work is not included here because there is no database). Use these numbers only to compare work
 * and to choose a starting batch size; confirm on a deployed Worker (observability CPU time) before
 * claiming any row count.
 */
import { MappingDefinitionSchema } from "@avuny/contracts"
import { unitsDescriptor } from "../src/api/modules/data-exchange/descriptors/units.js"
import { validateRow } from "../src/api/modules/data-exchange/import-validate.js"
import { buildCsv, buildNdjson, type ExportColumn } from "../src/api/modules/data-exchange/export-format.js"
import { buildXlsx } from "../src/api/modules/data-exchange/export-xlsx.js"

function cpuMs(fn: () => void, runs = 15): { median: number; max: number } {
  fn() // warm up the JIT: a cold Worker is slower than these numbers
  const t: number[] = []
  for (let i = 0; i < runs; i++) {
    const a = process.cpuUsage()
    fn()
    const d = process.cpuUsage(a)
    t.push((d.user + d.system) / 1000)
  }
  t.sort((x, y) => x - y)
  return { median: t[Math.floor(t.length / 2)]!, max: t[t.length - 1]! }
}

const mapping = MappingDefinitionSchema.parse({
  version: 1,
  entity: "unit",
  source: {},
  format: {},
  rules: ["name", "symbol", "type"].map((t) => ({ target: t, from: { column: t }, steps: [], onEmpty: "error" })),
})
const cols: ExportColumn[] = [
  { key: "name", header: "Name", type: "text" },
  { key: "sku", header: "SKU", type: "text" },
  { key: "qty", header: "Qty", type: "decimal" },
  { key: "price", header: "Price", type: "decimal" },
  { key: "on", header: "Active", type: "boolean" },
  { key: "d", header: "Date", type: "date" },
  { key: "note", header: "Note", type: "text" },
  { key: "a", header: "A", type: "text" },
  { key: "b", header: "B", type: "text" },
  { key: "c", header: "C", type: "text" },
]
const rowOf = (i: number) => ({ name: `Item ${i}`, sku: `SKU-${i}`, qty: "12.50", price: "199.99", on: i % 2 === 0, d: "2026-11-29T10:00:00Z", note: "a, b \"c\"", a: "x", b: "y", c: "z" })
const rows = (n: number) => Array.from({ length: n }, (_, i) => rowOf(i))

const out: Record<string, unknown>[] = []
for (const n of [25, 200]) {
  const r = cpuMs(() => {
    const seen = new Set<string>()
    for (let i = 0; i < n; i++) {
      const v = validateRow({ descriptor: unitsDescriptor, mapping, headers: ["name", "symbol", "type"], cells: [`Unit ${i}`, `u${i}`, "weight"], mode: "CREATE_ONLY", seenKeys: seen, existingKeys: new Set() })
      seen.add(v.key)
    }
  })
  out.push({ work: `validate ${n} rows (3 columns, no DB)`, ...r })
}
for (const n of [100, 500, 2000]) {
  const data = rows(n)
  out.push({ work: `CSV ${n} rows x 10 cols`, ...cpuMs(() => buildCsv(cols, data)) })
  out.push({ work: `NDJSON ${n} rows x 10 cols`, ...cpuMs(() => buildNdjson(cols, data)) })
  out.push({ work: `XLSX ${n} rows x 10 cols`, ...cpuMs(() => buildXlsx(cols, data)) })
}
console.log(JSON.stringify({ note: "Node local CPU ms, median and max of 15 runs. Not a Workers measurement.", node: process.version, results: out.map((o) => ({ ...o, median: +(o.median as number).toFixed(2), max: +(o.max as number).toFixed(2) })) }, null, 1))
