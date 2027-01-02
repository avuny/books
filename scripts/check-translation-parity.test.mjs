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
  SERVER_COPY_EXEMPT,
  SERVER_INTL_DIR,
  checkServerCopies,
  checkTree,
  compareErrorCopies,
  compareKeys,
  discoverNamespaces,
  evaluateNamespace,
  flattenKeys,
  readLocale,
  summarizeCopyFinding,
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

// ---- the server intl copies (#2189) ----
//
// The API keeps its own hand-copied `errors` block per module and never reads the contracts file, so
// a contracts copy fix passes every other check and changes nothing a user sees. These tests pin the
// half of the guard that compares the copies: exact values, both directions, and the exemption list
// that has to stay visible and honest.

const writeServerCopy = (root, module, locale, errors) => {
  const dir = path.join(root, SERVER_INTL_DIR, module)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, `${locale}.json`), JSON.stringify({ errors }, null, 2))
}

const makeCopyTree = ({ contracts = {}, server = {} }) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "server-copy-"))
  for (const [namespace, files] of Object.entries(contracts)) {
    for (const [locale, errors] of Object.entries(files)) {
      const dir = path.join(root, "packages/contracts/src", namespace, "locales")
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, `${locale}.json`), JSON.stringify({ errors }, null, 2))
    }
  }
  for (const [module, files] of Object.entries(server)) {
    for (const [locale, errors] of Object.entries(files)) writeServerCopy(root, module, locale, errors)
  }
  return root
}

test("compareErrorCopies reports missing, extra and differing keys, and treats a one-character difference as drift", () => {
  const contracts = { A: "one", B: "two", C: "three" }
  const server = { A: "one", B: "two.", D: "four" }
  const { missing, extra, differing } = compareErrorCopies(contracts, server)
  assert.deepEqual(missing, ["C"])
  assert.deepEqual(extra, ["D"])
  // A full stop is the difference that lets a wrong noun survive: no normalisation, ever.
  assert.deepEqual(differing, ["B"])
})

test("a module whose copy matches contracts passes", () => {
  const root = makeCopyTree({
    contracts: { "sales-order": { en: { A: "x" }, ar: { A: "س" } } },
    server: { "sales-order": { en: { A: "x" }, ar: { A: "س" } } },
  })
  const copies = checkServerCopies({ root })
  assert.equal(copies.findings.length, 0, JSON.stringify(copies.findings))
  assert.equal(copies.modules, 1)
})

test("a key missing from the copy fails, and the summary names the module, locale and key", () => {
  const root = makeCopyTree({
    contracts: { "sales-order": { en: { A: "x", B: "y" }, ar: { A: "س", B: "ص" } } },
    server: { "sales-order": { en: { A: "x" }, ar: { A: "س" } } },
  })
  const copies = checkServerCopies({ root })
  const finding = copies.findings.find((entry) => entry.kind === "missing" && entry.locale === "ar")
  assert.ok(finding, JSON.stringify(copies.findings))
  assert.equal(finding.count, 1)
  assert.deepEqual(finding.keys, ["B"])
  assert.match(summarizeCopyFinding(finding).join("\n"), /sales-order \[ar\]: 1 error key\(s\) missing from the contracts copy/)
})

test("a key the copy carries and contracts does not fails as extra, so the cure is chosen deliberately", () => {
  const root = makeCopyTree({
    contracts: { expenses: { en: { A: "x" } } },
    server: { expenses: { en: { A: "x", B: "only the server sends this" } } },
  })
  const copies = checkServerCopies({ root })
  const finding = copies.findings.find((entry) => entry.kind === "extra")
  assert.ok(finding, JSON.stringify(copies.findings))
  assert.deepEqual(finding.keys, ["B"])
})

test("a wrong noun in the copy fails even when the key sets match exactly", () => {
  const root = makeCopyTree({
    contracts: { "sales-order": { en: { A: "x" }, ar: { SALES_ORDER_NOT_EDITABLE: "يمكن تعديل أوامر البيع المسودة فقط" } } },
    server: { "sales-order": { en: { A: "x" }, ar: { SALES_ORDER_NOT_EDITABLE: "يمكن تعديل أوامر الشراء المسودة فقط" } } },
  })
  const copies = checkServerCopies({ root })
  const finding = copies.findings.find((entry) => entry.kind === "differing")
  assert.ok(finding, "a key-only comparison would pass this tree, which is exactly the #2189 defect")
  assert.equal(finding.count, 1)
  assert.match(summarizeCopyFinding(finding).join("\n"), /differing in value/)
})

test("an exempt module with no contracts block passes, and the exemption is the script's own list", () => {
  const root = makeCopyTree({ server: { admin: { en: { A: "x" }, ar: { A: "س" } } } })
  assert.ok(Object.hasOwn(SERVER_COPY_EXEMPT, "admin"))
  const copies = checkServerCopies({ root })
  assert.equal(copies.findings.length, 0, JSON.stringify(copies.findings))
  assert.equal(copies.results[0].status, "exempt")
})

test("an exempt module that has since gained a contracts block fails until it is removed from the list", () => {
  const root = makeCopyTree({
    contracts: { admin: { en: { A: "x" } } },
    server: { admin: { en: { A: "x" } } },
  })
  const copies = checkServerCopies({ root })
  const finding = copies.findings.find((entry) => entry.kind === "exempted-with-contracts")
  assert.ok(finding, JSON.stringify(copies.findings))
  assert.match(summarizeCopyFinding(finding).join("\n"), /remove admin from SERVER_COPY_EXEMPT/)
})

test("a module with no contracts block that is not exempt fails rather than passing quietly", () => {
  const root = makeCopyTree({ server: { "some-new-module": { en: { A: "x" } } } })
  const copies = checkServerCopies({ root })
  const finding = copies.findings.find((entry) => entry.kind === "unexempted")
  assert.ok(finding, JSON.stringify(copies.findings))
  assert.match(summarizeCopyFinding(finding).join("\n"), /not on SERVER_COPY_EXEMPT/)
})

test("an exemption for a module that no longer ships a copy is reported as stale", () => {
  const root = makeCopyTree({ server: { admin: { en: { A: "x" } } } })
  const copies = checkServerCopies({ root, exempt: { admin: "kept", gone: "removed module" } })
  assert.deepEqual(copies.staleExempt, ["gone"])
})

test("the CLI fails on a drifted copy and names it, so the CI step that runs the guard catches it", () => {
  const root = makeCopyTree({
    contracts: { "sales-order": { en: { A: "x" } } },
    server: { "sales-order": { en: { A: "wrong noun" } } },
  })
  writeBaseline(root, {})
  const result = runGuard(root)
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /FAIL copy sales-order \[en\] differing/)
})

test("the CLI fails when the copy directory exists but yields no module", () => {
  const root = makeCopyTree({ contracts: { unit: { en: { A: "x" } } } })
  fs.mkdirSync(path.join(root, SERVER_INTL_DIR), { recursive: true })
  writeBaseline(root, {})
  const result = runGuard(root)
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /no module under/)
})

test("the real tree ships server copies, so the copy half of the guard is not inert", () => {
  const root = fileURLToPath(new URL("..", import.meta.url))
  const copies = checkServerCopies({ root })
  assert.ok(copies.modules > 0, "the repository must yield server copy modules, or this half is inert")
})

test("no cure line tells anyone to overwrite a server intl file", () => {
  // The files carry other top-level blocks (`labels`, `create`, `table`, `actions`, `update`) that this
  // guard does not compare, so a `jq '{errors}' … > <file>` cure would delete them. Both review seats
  // caught this in the first version of the cure text (#2192); this test keeps it from coming back.
  const findings = [
    { kind: "missing", module: "sales-order", locale: "ar", count: 1, keys: ["A"] },
    { kind: "extra", module: "expenses", locale: "en", count: 1, keys: ["B"] },
    { kind: "differing", module: "accounting", locale: "en", count: 1, keys: ["C"] },
    { kind: "absent", module: "tax", locale: "ar", count: 1, keys: [] },
    { kind: "unexempted", module: "brand-new", locale: "en", count: 1, keys: [] },
    { kind: "exempted-with-contracts", module: "admin", locale: "en", count: 1, keys: [] },
  ]
  for (const finding of findings) {
    const text = summarizeCopyFinding(finding).join("\n")
    assert.ok(!text.includes("jq '{errors}'"), `cure text must not print the destructive command: ${text}`)
    assert.ok(!/> \$\{?SERVER_INTL_DIR|> apps\/server/.test(text), `cure text must not redirect over the file: ${text}`)
  }
})
