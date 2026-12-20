#!/usr/bin/env node
// Guards the i18n freeze: no new per-language columns (`*_ar` / `*_en`, camel `*Ar` / `*En`).
// Until the scalable translations pattern is chosen (#1932), the only way to hold the freeze is a
// check that fails when a column appears.
//
// Scans the drizzle schema sources for column definitions whose DB name ends _ar/_en (or Ar/En) and
// compares against scripts/i18n-columns.allowlist.json. An unlisted column fails. A listed column
// that no longer exists also fails, so the list shrinks deliberately as tables migrate.
//
// Usage: node packages/db/scripts/check-i18n-columns.mjs [--write]

import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs"
import { join, dirname, relative } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const schemaRoot = join(here, "..", "src", "schema")
const allowlistPath = join(here, "i18n-columns.allowlist.json")

const TABLE = /pgTable\(\s*"([A-Za-z0-9_]+)"/g
const COLUMN = /\n\s*([A-Za-z0-9_]+)\s*:\s*[A-Za-z0-9_]+\(\s*"([A-Za-z0-9_]+)"/g
const PER_LANGUAGE = /(_ar|_en|Ar|En)$/

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const p = join(dir, entry)
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".ts") ? [p] : []
  })
}

function scan(root = schemaRoot) {
  const found = []
  for (const file of walk(root)) {
    const source = readFileSync(file, "utf8")
    const tables = [...source.matchAll(TABLE)].map((m) => ({ at: m.index, name: m[1] }))
    for (const m of source.matchAll(COLUMN)) {
      const dbName = m[2]
      if (!PER_LANGUAGE.test(dbName)) continue
      let table = "?"
      for (const t of tables) if (t.at < m.index) table = t.name
      found.push({ table, column: dbName, file: relative(join(here, "..", "..", ".."), file) })
    }
  }
  return found.sort((a, b) => (a.table + a.column).localeCompare(b.table + b.column))
}

const key = (c) => `${c.table}.${c.column}`
const current = scan()

if (process.argv.includes("--write")) {
  writeFileSync(allowlistPath, JSON.stringify(current, null, 2) + "\n")
  console.log(`wrote ${current.length} per-language columns to ${relative(process.cwd(), allowlistPath)}`)
  process.exit(0)
}

const allowed = JSON.parse(readFileSync(allowlistPath, "utf8"))
const allowedKeys = new Set(allowed.map(key))
const currentKeys = new Set(current.map(key))
const added = current.filter((c) => !allowedKeys.has(key(c)))
const removed = allowed.filter((c) => !currentKeys.has(key(c)))

if (added.length) {
  console.error("New per-language column(s) found. The i18n freeze forbids these:")
  for (const c of added) console.error(`  + ${key(c)}  (${c.file})`)
  console.error("Use the translations pattern instead. A deliberate migration step shrinks this allowlist in the same PR that removes the column; it does not grow.")
}
if (removed.length) {
  console.error("Allowlisted column(s) are gone. Update the allowlist in the same PR:")
  for (const c of removed) console.error(`  - ${key(c)}`)
}
if (added.length || removed.length) process.exit(1)
console.log(`i18n column guard: ${current.length} per-language columns, all allowlisted.`)
