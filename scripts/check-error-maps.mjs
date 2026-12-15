#!/usr/bin/env node
/**
 * Error-map parity check.
 *
 * Every `<module>.error-map.ts` in the server declares `satisfies Record<XErrorCode | "EXTRA", ...>`.
 * That is an exhaustiveness check the compiler enforces only when someone runs `tsc` over the whole
 * server, which is minutes into a CI matrix. This script does the same comparison in a second, so a
 * contract that gains a code without its map (or the other way round) fails fast instead of surfacing
 * as a type error deep in a job.
 *
 * It reads the contract modules in `packages/contracts/src/**` for the code objects, so it needs no
 * build and no database.
 *
 * Usage: node scripts/check-error-maps.mjs                  (exit 1 when a map is missing a code,
 *                                                           or when a map that carries the clause
 *                                                           cannot be read)
 *        node scripts/check-error-maps.mjs --list-skipped   also name every map that was skipped
 *
 * The summary reports what was actually compared. A map is "compared" when the check can read the
 * type in its `satisfies Record<...>` clause; "skipped by shape" means the file has no such clause
 * (those maps are built from the contract object, so they are exhaustive by construction);
 * "unresolved" means the clause is there but the check could not read it, which is a hole and
 * therefore a failure rather than a footnote (#1285 review, 7604241865).
 */
import fs from "node:fs"
import path from "node:path"

const root = process.cwd()
const modulesDir = path.join(root, "apps/server/src/api/modules")
const contractsDir = path.join(root, "packages/contracts/src")

/** All `export const X = { A: "A", ... } as const` code objects in the contracts package. */
const contractCodes = new Map()
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full)
    else if (entry.name.endsWith(".ts") && !entry.name.includes(".test.")) {
      const text = fs.readFileSync(full, "utf8")
      for (const match of text.matchAll(/export const (\w+ErrorCode) = \{([\s\S]*?)\n\} as const/g)) {
        const keys = [...match[2].matchAll(/^\s{2}([A-Z][A-Z0-9_]+):/gm)].map((m) => m[1])
        contractCodes.set(match[1], { keys, file: path.relative(root, full) })
      }
    }
  }
}
walk(contractsDir)

const maps = []
const collect = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) collect(full)
    else if (entry.name.endsWith(".error-map.ts")) maps.push(full)
  }
}
collect(modulesDir)

const problems = []
const skipped = []
const unresolved = []
let compared = 0
const listSkipped = process.argv.includes("--list-skipped")

for (const file of maps.sort()) {
  const text = fs.readFileSync(file, "utf8")
  // Two shapes exist in the tree: `Record<Code, ErrorMeta>` and `Record<Code, (typeof errors)[...]>`.
  const satisfies = text.match(/satisfies\s+Record<\s*([^,>]+?)\s*,/)
  if (!satisfies) {
    skipped.push(`${path.relative(root, file)}: no \`satisfies Record<...>\` clause`)
    continue
  }
  const typeArg = satisfies[1]
  const localAlias = [...typeArg.matchAll(/\b(\w+)\b/g)].map((m) => m[1]).filter((name) => name !== "Record")
  const extraLiterals = [...typeArg.matchAll(/"([^"]+)"/g)].map((m) => m[1])

  // The type name in the map is often an alias (`import { ItemErrorCode as Code }`), and the import
  // may be type-only (`import type { AccountingErrorCode as Code }`), which is still a real map.
  const required = new Set(extraLiterals)
  let resolved = false
  for (const name of localAlias) {
    let contractName = name
    const aliasImport = text.match(
      new RegExp(`import\\s+(?:type\\s+)?\\{[^}]*\\b(\\w+)\\s+as\\s+${name}\\b[^}]*\\}`)
    )
    if (aliasImport) contractName = aliasImport[1]
    const codes = contractCodes.get(contractName)
    if (codes) {
      codes.keys.forEach((key) => required.add(key))
      resolved = true
    }
  }
  if (!resolved) {
    unresolved.push(`${path.relative(root, file)}: could not resolve ${typeArg.replace(/\s+/g, " ")}`)
    continue
  }
  compared++

  const declared = new Set([...text.matchAll(/^\s{2}([A-Z][A-Z0-9_]+):/gm)].map((m) => m[1]))
  const missing = [...required].filter((key) => !declared.has(key))
  if (missing.length > 0) problems.push({ file: path.relative(root, file), missing })
}

if (listSkipped) for (const entry of skipped) console.log(`skip ${entry}`)
if (unresolved.length > 0) {
  for (const entry of unresolved) console.error(`unresolved ${entry}`)
  console.error(
    `\n${unresolved.length} error map(s) carry a \`satisfies Record<...>\` clause this check cannot read, ` +
      `so a missing code there would be invisible. Teach the resolver the shape, or say in the map why ` +
      `the check must skip it.`
  )
  process.exit(1)
}
if (problems.length > 0) {
  for (const problem of problems) {
    console.error(`${problem.file}: missing ${problem.missing.join(", ")}`)
  }
  console.error(
    `\n${problems.length} error map(s) are missing a code their contract declares. ` +
      `The build would fail on the same thing; add the code to the map (and to its locale files).`
  )
  process.exit(1)
}
console.log(
  `error maps: ${compared} compared, ${skipped.length} skipped by shape (no \`satisfies Record<...>\` clause), ` +
    `${contractCodes.size} contract code sets, all complete`
)
