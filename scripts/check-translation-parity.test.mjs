// Unit tests for scripts/check-translation-parity.mjs (#1946 follow-up).
//
// The guard runs on the real tree in the unit job; these tests pin the parts that are easy to get
// subtly wrong — what counts as a leaf key, which side of the comparison a key lands on, and the
// baseline rule that makes the guard useful instead of noisy: a recorded gap passes at or below
// its number, fails when it grows, and never quietly allows a namespace that is not in the file.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

import {
  BASE_LOCALE,
  COMPARED_LOCALES,
  checkTree,
  compareKeys,
  discoverNamespaces,
  evaluateNamespace,
  flattenKeys,
  readLocale,
  summarizeFindings,
} from "./check-translation-parity.mjs"

const writeLocale = (root, namespace, locale, document) => {
  const dir = path.join(root, "packages/contracts/src", namespace, "locales")
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, `${locale}.json`), JSON.stringify(document, null, 2))
}

const makeTree = (namespaces) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "translation-parity-"))
  for (const [namespace, files] of Object.entries(namespaces)) {
    for (const [locale, document] of Object.entries(files)) writeLocale(root, namespace, locale, document)
  }
  return root
}

const SCRIPT = fileURLToPath(new URL("./check-translation-parity.mjs", import.meta.url))

// The guard's tooth is its exit code: the workflow step is a bare `node
// ./scripts/check-translation-parity.mjs`, so a run that printed FAIL and exited 0 would pass the
// job and leave the gap exactly where it was. These tests run the CLI as a process rather than
// calling the exported functions, because that is the contract CI reads (#2068 review, 7991457871).
const runGuard = (root) => spawnSync(process.execPath, [SCRIPT], { cwd: root, encoding: "utf8" })

const writeBaseline = (root, allow) => {
  const dir = path.join(root, "scripts")
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, "translation-parity.baseline.json"), JSON.stringify({ why: "test", allow }))
}

test("flattenKeys joins leaf paths and sorts them", () => {
  assert.deepEqual(flattenKeys({ b: "x", a: { c: "y", d: { e: "z" } } }), ["a.c", "a.d.e", "b"])
})

test("flattenKeys treats an empty object as no keys and an array as one key", () => {
  assert.deepEqual(flattenKeys({ a: {}, b: [] }), ["b"])
})

test("compareKeys reports both directions", () => {
  const { missing, extra } = compareKeys(["a", "b", "c"], ["b", "c", "d"])
  assert.deepEqual(missing, ["a"])
  assert.deepEqual(extra, ["d"])
})

test("a namespace at parity passes", () => {
  const result = evaluateNamespace({
    namespace: "unit",
    locale: "ar",
    missing: [],
    extra: [],
    allowed: undefined,
  })
  assert.equal(result.status, "ok")
  assert.equal(result.findings.length, 0)
})

test("a namespace with no baseline entry fails on any missing key", () => {
  const result = evaluateNamespace({
    namespace: "unit",
    locale: "ar",
    missing: ["errors.UNIT_NOT_FOUND"],
    extra: [],
    allowed: undefined,
  })
  assert.equal(result.status, "fail")
  assert.equal(result.findings[0].kind, "missing")
  assert.equal(result.findings[0].count, 1)
  assert.equal(result.findings[0].allowed, 0)
})

test("a baselined gap passes at its recorded number and names itself as baseline", () => {
  const missing = Array.from({ length: 3 }, (_, index) => `k${index}`)
  const result = evaluateNamespace({
    namespace: "platform-admin",
    locale: "ar",
    missing,
    extra: [],
    allowed: { missing: 3, extra: 0 },
  })
  assert.equal(result.status, "baseline")
  assert.equal(result.findings.length, 0)
  assert.equal(result.improved, false)
})

test("a baselined gap that grows fails", () => {
  const missing = Array.from({ length: 4 }, (_, index) => `k${index}`)
  const result = evaluateNamespace({
    namespace: "platform-admin",
    locale: "ar",
    missing,
    extra: [],
    allowed: { missing: 3, extra: 0 },
  })
  assert.equal(result.status, "fail")
  assert.equal(result.findings[0].count, 4)
  assert.equal(result.findings[0].allowed, 3)
})

test("a baselined gap that shrinks passes and reports a ratchet", () => {
  const result = evaluateNamespace({
    namespace: "platform-admin",
    locale: "ar",
    missing: ["k0"],
    extra: [],
    allowed: { missing: 3, extra: 0 },
  })
  assert.equal(result.status, "ok")
  assert.equal(result.improved, true)
})

test("extra keys in the compared locale fail even when the namespace is baselined for missing", () => {
  const result = evaluateNamespace({
    namespace: "platform-admin",
    locale: "ar",
    missing: [],
    extra: ["stale.key"],
    allowed: { missing: 3, extra: 0 },
  })
  assert.equal(result.status, "fail")
  assert.equal(result.findings[0].kind, "extra")
})

test("checkTree passes a tree where every namespace is at parity", () => {
  const root = makeTree({
    unit: { en: { a: "x", b: { c: "y" } }, ar: { a: "س", b: { c: "ص" } } },
  })
  writeBaseline(root, {})
  const { findings, results, stale } = checkTree({ root })
  assert.deepEqual(findings, [])
  assert.deepEqual(stale, [])
  assert.equal(results.length, COMPARED_LOCALES.length)
  assert.equal(results[0].status, "ok")
})

test("checkTree fails a namespace that is missing keys and has no baseline entry", () => {
  const root = makeTree({
    unit: { en: { a: "x", b: "y" }, ar: { a: "س" } },
  })
  writeBaseline(root, {})
  const { findings } = checkTree({ root })
  assert.equal(findings.length, 1)
  assert.equal(findings[0].namespace, "unit")
  assert.equal(findings[0].count, 1)
  assert.deepEqual(findings[0].keys, ["b"])
})

test("checkTree accepts a baselined gap at its recorded number", () => {
  const root = makeTree({
    "platform-admin": { en: { a: "x", b: "y", c: "z" }, ar: { a: "س" } },
  })
  writeBaseline(root, { "platform-admin": { ar: { missing: 2, extra: 0 } } })
  const { findings, results } = checkTree({ root })
  assert.deepEqual(findings, [])
  assert.equal(results[0].status, "baseline")
})

test("checkTree fails when a namespace ships a base locale but no compared locale", () => {
  const root = makeTree({ unit: { en: { a: "x" } } })
  writeBaseline(root, {})
  const { findings } = checkTree({ root })
  assert.equal(findings.length, 1)
  assert.equal(findings[0].kind, "absent")
  assert.equal(findings[0].locale, "ar")
})

test("checkTree reports a baseline entry whose namespace is gone as stale", () => {
  const root = makeTree({ unit: { en: { a: "x" }, ar: { a: "س" } } })
  writeBaseline(root, { "platform-admin": { ar: { missing: 922, extra: 0 } } })
  const { stale, findings } = checkTree({ root })
  assert.deepEqual(findings, [])
  assert.deepEqual(stale, ["platform-admin"])
})

test("discoverNamespaces and readLocale read the tree rather than a fixed list", () => {
  const root = makeTree({
    unit: { en: { a: "x" }, ar: { a: "س" } },
    tax: { en: { b: "y" }, ar: { b: "ص" } },
  })
  assert.deepEqual(discoverNamespaces(root), ["tax", "unit"])
  const read = readLocale(root, "unit", BASE_LOCALE)
  assert.equal(read.exists, true)
  assert.deepEqual(read.keys, ["a"])
  assert.equal(readLocale(root, "unit", "fr").exists, false)
})

test("summarizeFindings names the namespace, the locale and the count", () => {
  const lines = summarizeFindings({ kind: "missing", namespace: "unit", locale: "ar", count: 2, allowed: 0, keys: ["a", "b"] })
  assert.match(lines[0], /unit: 2 key\(s\) missing in ar, allowed 0/)
  assert.match(lines[1], /first keys: a, b/)
  assert.match(lines[2], /cure:/)
})

test("the CLI exits 0 on a tree where every namespace is at parity", () => {
  const root = makeTree({ unit: { en: { a: "x" }, ar: { a: "س" } } })
  writeBaseline(root, {})
  const result = runGuard(root)
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /0 finding\(s\)/)
})

test("the CLI exits non-zero on a drifted namespace, and names it", () => {
  const root = makeTree({ unit: { en: { a: "x", b: "y" }, ar: { a: "س" } } })
  writeBaseline(root, {})
  const result = runGuard(root)
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /FAIL unit \[ar\]/)
  assert.match(result.stderr, /1 key\(s\) missing in ar, allowed 0/)
})

test("the CLI exits non-zero when a baselined gap has grown", () => {
  const root = makeTree({ "platform-admin": { en: { a: "x", b: "y", c: "z" }, ar: { a: "س" } } })
  writeBaseline(root, { "platform-admin": { ar: { missing: 1, extra: 0 } } })
  const result = runGuard(root)
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /2 key\(s\) missing in ar, allowed 1/)
})

test("the CLI exits non-zero when the baseline names a namespace that is gone", () => {
  const root = makeTree({ unit: { en: { a: "x" }, ar: { a: "س" } } })
  writeBaseline(root, { gone: { ar: { missing: 3, extra: 0 } } })
  const result = runGuard(root)
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /records gone, which no longer ships/)
})

// A guard that inspects nothing must not report success. Discovery is a directory walk, so a moved
// contracts directory or a wrong working directory yields zero namespaces and zero findings; before
// this case the guard printed `0 namespace(s) compared` and exited 0, which is a green line for a
// check that never looked at a file.
test("a tree with no namespaces fails instead of reporting zero findings", () => {
  const root = makeTree({})
  const run = runGuard(root)
  assert.equal(run.status, 1, `expected exit 1, got ${run.status}: ${run.stdout}${run.stderr}`)
  assert.match(run.stderr, /nothing was inspected/)
  assert.match(run.stdout, /0 namespace\(s\) compared/)
})

test("the real tree is inspected, so the empty-tree guard does not fire on it", () => {
  const root = fileURLToPath(new URL("..", import.meta.url))
  const { namespaces } = checkTree({ root })
  assert.ok(namespaces > 0, "the repository root must yield namespaces, or the guard is inert")
})
