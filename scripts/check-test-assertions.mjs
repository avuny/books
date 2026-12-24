#!/usr/bin/env node
/**
 * Test-assertion guard: no `.fails(` in a suite (#1510).
 *
 * `it.fails` inverts what green means. The case is green while the behaviour it describes is still
 * wrong, and it turns red at the moment somebody fixes the bug - so the fix reads as a regression.
 * Worse, a case written that way can assert the opposite of the spec and stay green indefinitely:
 * the F7 case in `inventory-transfer.costing.int.test.ts` asserted that a WAC transfer writes a
 * 4000 TRANSIT layer, which R33 and AC7 forbid, and it was green because the engine was right and
 * the test was wrong (#1471, fixed in #1509).
 *
 * The comment above that case named the finding, pointed at the issue and explained the gap, and it
 * still pointed the wrong way for weeks. So the rule is a guard, not a convention.
 *
 * Usage: node scripts/check-test-assertions.mjs
 *        node scripts/check-test-assertions.mjs --list-files
 *
 * Source only: no build, no database, milliseconds. The self-test runs first and on every run, so a
 * matcher that has stopped matching fails here instead of reporting a clean tree - a guard that
 * cannot fail is not a guard.
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const root = process.cwd()

/** Directories that never hold first-party source. */
const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".turbo",
  ".next",
  ".vercel",
  ".wrangler",
  "dist",
  "build",
  "coverage",
  "playwright-report",
  "test-results",
])

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"])

/**
 * This file, which has to contain the pattern to explain it and to build the self-test fixture.
 * It is the only exception, and it is by path rather than by a rule a suite could copy.
 */
const SELF = path.join(root, "scripts", "check-test-assertions.mjs")

/**
 * The matcher, in one place so the self-test exercises the same code the scan uses.
 *
 * `.fails(` is Vitest's chained modifier: `it.fails`, `test.fails`, and the `it.skipIf(x).fails`
 * form this repository actually used. It is matched as written - a `.fails` property that is not
 * called is not a modifier and is not what this guard is about.
 */
const FAILS = /\.fails\s*\(/

const listFiles = (dir, into) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue
      listFiles(path.join(dir, entry.name), into)
    } else if (SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
      const file = path.join(dir, entry.name)
      if (file === SELF) continue
      into.push(file)
    }
  }
  return into
}

const hitsIn = (file) => {
  const lines = fs.readFileSync(file, "utf8").split("\n")
  const found = []
  lines.forEach((line, index) => {
    if (FAILS.test(line)) found.push({ line: index + 1, text: line.trim() })
  })
  return found
}

/**
 * Proves the matcher still matches and still ignores a clean case, on a throwaway fixture. Runs on
 * every invocation: it costs a millisecond and it is the difference between a guard and a comment.
 */
const selfTest = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "test-assertion-guard-"))
  try {
    const dirty = path.join(dir, "dirty.test.ts")
    const clean = path.join(dir, "clean.test.ts")
    fs.writeFileSync(dirty, ['it.fails("inverted", async () => {', "  expect(1).toBe(2)", "})"].join("\n"))
    fs.writeFileSync(clean, ['it("straight", async () => {', "  expect(1).toBe(1)", "})"].join("\n"))

    const dirtyHits = hitsIn(dirty)
    const cleanHits = hitsIn(clean)
    if (dirtyHits.length !== 1 || cleanHits.length !== 0) {
      console.error(
        `check-test-assertions: the self-test failed, so this check cannot be trusted.\n` +
          `  expected 1 hit in the dirty fixture and 0 in the clean one, got ${dirtyHits.length} and ${cleanHits.length}.\n` +
          `  The matcher is ${FAILS}. Fix it before relying on this guard.`
      )
      process.exit(1)
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

selfTest()

const files = listFiles(root, [])

// A run that inspected nothing is not a pass (#2119). Discovery is a directory walk, so a moved
// source tree, a wrong working directory or a skipped list leaves zero files to read - and until
// this floor existed the guard printed "no `.fails(` in 0 source files" and exited 0, which is the
// same green-on-nothing the parity and tsc guards were cured of in #2111.
if (files.length === 0) {
  console.error(
    "check-test-assertions: FAIL nothing was inspected: no source file was found under " + root + "\n" +
      "     cure: run this from the repository root, and check that the source directories this guard walks still exist",
  )
  process.exit(1)
}
const hits = []
for (const file of files) {
  for (const hit of hitsIn(file)) hits.push({ file: path.relative(root, file).split(path.sep).join("/"), ...hit })
}

if (process.argv.includes("--list-files")) {
  console.log(`check-test-assertions: scanned ${files.length} source files`)
}

if (hits.length > 0) {
  console.error("check-test-assertions: `.fails(` inverts what a passing suite means (#1510).\n")
  for (const hit of hits) console.error(`  ${hit.file}:${hit.line}  ${hit.text}`)
  console.error(
    `\n${hits.length} case${hits.length === 1 ? "" : "s"} to rewrite. Write the spec's expectation as a normal ` +
      `\`it\` instead: it fails until the code catches up, which is what a test is for, and it cannot pass in ` +
      `the wrong direction while it waits.`
  )
  process.exit(1)
}

console.log(`check-test-assertions: no \`.fails(\` in ${files.length} source files`)
