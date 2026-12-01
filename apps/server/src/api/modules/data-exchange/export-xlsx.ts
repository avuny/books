import { safeCell } from "./import-report.js"
import { formatValue, type ExportColumn } from "./export-format.js"

/**
 * Minimal single-sheet XLSX writer with no dependencies (export.md section 1). The package is a
 * ZIP with stored (uncompressed) entries. Cells: real numbers, booleans and dates, text as inline
 * strings. Text that starts with a formula character gets a leading apostrophe (AC8).
 * Multi-sheet files and layouts wait for phase 10.
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(buf: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** ZIP with stored entries. */
export function zipStore(entries: readonly { name: string; data: Buffer }[]): Buffer {
  const parts: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const e of entries) {
    const name = Buffer.from(e.name, "utf8")
    const crc = crc32(e.data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6) // UTF-8 names
    local.writeUInt16LE(0, 8) // stored
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0x21, 12) // 1980-01-01
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(e.data.length, 18)
    local.writeUInt32LE(e.data.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    parts.push(local, name, e.data)
    const c = Buffer.alloc(46)
    c.writeUInt32LE(0x02014b50, 0)
    c.writeUInt16LE(20, 4)
    c.writeUInt16LE(20, 6)
    c.writeUInt16LE(0x0800, 8)
    c.writeUInt16LE(0, 10)
    c.writeUInt16LE(0, 12)
    c.writeUInt16LE(0x21, 14)
    c.writeUInt32LE(crc, 16)
    c.writeUInt32LE(e.data.length, 20)
    c.writeUInt32LE(e.data.length, 24)
    c.writeUInt16LE(name.length, 28)
    c.writeUInt32LE(offset, 42)
    central.push(c, name)
    offset += 30 + name.length + e.data.length
  }
  const centralBuf = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralBuf.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, centralBuf, end])
}

// eslint-disable-next-line no-control-regex
const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g
const esc = (s: string) =>
  s.replace(INVALID_XML, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

/** Column letters: 0 is A, 26 is AA. */
export function columnName(i: number): string {
  let n = i
  let s = ""
  do {
    s = String.fromCharCode(65 + (n % 26)) + s
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return s
}

const NUMBER = /^-?\d+(\.\d+)?$/
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}/

/** Excel serial day for a UTC date (1900 date system). */
export function excelSerial(d: Date): number {
  return Math.floor(d.getTime() / 86400000) + 25569
}

const STYLE_DATE = 1
const STYLE_HEADER = 2

function textCell(ref: string, text: string, style?: number): string {
  const s = style ? ` s="${style}"` : ""
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(text)}</t></is></c>`
}

function cell(ref: string, value: unknown, type: ExportColumn["type"]): string {
  if (value === null || value === undefined || value === "") return ""
  if (type === "integer" || type === "decimal") {
    const s = String(value)
    return NUMBER.test(s) ? `<c r="${ref}"><v>${s}</v></c>` : textCell(ref, safeCell(s))
  }
  if (type === "boolean") {
    const b = value === true || value === "true" || value === 1 || value === "1"
    return `<c r="${ref}" t="b"><v>${b ? 1 : 0}</v></c>`
  }
  if (type === "date" || type === "datetime") {
    const d = value instanceof Date ? value : new Date(String(value))
    if (!Number.isNaN(d.getTime()) && (value instanceof Date || DATE_ONLY.test(String(value)))) {
      return `<c r="${ref}" s="${STYLE_DATE}"><v>${excelSerial(d)}</v></c>`
    }
  }
  return textCell(ref, safeCell(formatValue(value, type)))
}

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'

export interface XlsxSheet {
  name: string
  columns: readonly ExportColumn[]
  rows: readonly Record<string, unknown>[]
}

const CT = "application/vnd.openxmlformats-officedocument.spreadsheetml"
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

/** Sheet names: no \\ / ? * [ ] :, at most 31 characters, unique (case-insensitive). */
export function sheetNames(names: readonly string[]): string[] {
  const used = new Set<string>()
  return names.map((n) => {
    const base = n.replace(/[\\/?*[\]:]/g, "").trim().slice(0, 31) || "Sheet"
    let name = base
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base.slice(0, 31 - String(i).length - 1)}_${i}`
    used.add(name.toLowerCase())
    return name
  })
}

function sheetXml(columns: readonly ExportColumn[], rows: readonly Record<string, unknown>[], rtl: boolean): string {
  const header = columns.map((c, i) => textCell(`${columnName(i)}1`, safeCell(c.header), STYLE_HEADER)).join("")
  const body = rows
    .map((r, ri) => {
      const n = ri + 2
      return `<row r="${n}">${columns.map((c, i) => cell(`${columnName(i)}${n}`, r[c.key], c.type)).join("")}</row>`
    })
    .join("")
  const rt = rtl ? ' rightToLeft="1"' : ""
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet ${NS}>` +
    `<sheetViews><sheetView workbookViewId="0"${rt}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<sheetData><row r="1">${header}</row>${body}</sheetData></worksheet>`
  )
}

/** One workbook, one sheet per entity (export.md section 1). Set rtl for Arabic layouts. */
export function buildWorkbook(sheets: readonly XlsxSheet[], options: { rtl?: boolean } = {}): Buffer {
  if (sheets.length === 0) throw new Error("A workbook needs at least one sheet")
  const names = sheetNames(sheets.map((s) => s.name))
  const styles =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet ${NS}>` +
    `<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts>` +
    `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
    `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
    `<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
    `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
  const x = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
  const files: { name: string; text: string }[] = [
    {
      name: "[Content_Types].xml",
      text:
        `${x}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/>` +
        sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}.worksheet+xml"/>`).join("") +
        `<Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/></Types>`,
    },
    {
      name: "_rels/.rels",
      text: `${x}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      text:
        `${x}<workbook ${NS} xmlns:r="${REL}"><sheets>` +
        names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") +
        `</sheets></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      text:
        `${x}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") +
        `<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: "xl/styles.xml", text: styles },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, text: sheetXml(s.columns, s.rows, options.rtl === true) })),
  ]
  return zipStore(files.map((f) => ({ name: f.name, data: Buffer.from(f.text, "utf8") })))
}

export function buildXlsx(columns: readonly ExportColumn[], rows: readonly Record<string, unknown>[], sheetName = "Export"): Buffer {
  return buildWorkbook([{ name: sheetName, columns, rows }])
}
