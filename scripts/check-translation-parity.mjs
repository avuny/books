#!/usr/bin/env node
/**
 * Translation key parity.
 *
 * Every UI namespace ships `packages/contracts/src/<domain>/locales/{en,ar}.json`, and nothing
 * compared the two files until this guard. On 23 Dec 2026 `platform-admin` carried 945 English
 * keys against 23 Arabic — a gap of 922, in the admin UI, with no job failing and no way for a
 * reader to notice from the code. That is not a judgement call about copy; it is drift, and the
 * only thing that stops it recurring is a check that fails when it happens.
 *
 * What this compares: the set of leaf key paths in the base locale against each other locale, per
 * namespace. Not the values — whether a string is a good translation is a person's call, and a
 * script that guessed at it would fail honest work.
 *
 * The baseline. A namespace that is already behind when the guard lands cannot be fixed by the
 * person whose pull request happens to hit it, so `scripts/translation-parity.baseline.json`
 * records the gap that exists today, per namespace and locale. A baselined namespace passes at or
 * below its recorded gap and fails if it drifts further, so the gap can only shrink. When it does
 * shrink the guard says so and asks for the baseline to be lowered, because a ratchet nobody
 * tightens is a footnote.
 *
 * Usage: node scripts/check-translation-parity.mjs
 *        node scripts/check-translation-parity.mjs --json
 * Exit 1 when a namespace is missing or extra keys beyond what the baseline records, when a
 * locale file is absent, or when the baseline names a namespace that no longer exists.
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const DEFAULT_CONTRACTS_DIR = "packages/contracts/src"
export const DEFAULT_BASELINE = "scripts/translation-parity.baseline.json"
export const BASE_LOCALE = "en"
export const COMPARED_LOCALES = ["ar"]

/**
 * Leaf key paths of a locale document, dot-joined, e.g. `errors.TAX_CODE_NOT_FOUND`.
 * A leaf is anything that is not a plain object, so a translated string that happens to be an
 * array still counts as one key.
 */
export function flattenKeys(value, prefix = "") {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return prefix === "" ? [] : [prefix]
  }
  const keys = []
  for (const [key, child] of Object.entries(value)) {
    const at = prefix === "" ? key : `${prefix}.${key}`
    keys.push(...flattenKeys(child, at))
  }
  return keys.sort()
}

/** Keys in `base` that `other` lacks, and keys `other` carries that `base` does not. */
export function compareKeys(base, other) {
  const baseSet = new Set(base)
  const otherSet = new Set(other)
  return {
    missing: base.filter((key) => !otherSet.has(key)),
    extra: other.filter((key) => !baseSet.has(key)),
  }
}

/** Every namespace directory that ships a base-locale file, sorted by name. */
export function discoverNamespaces(root, contractsDir = DEFAULT_CONTRACTS_DIR) {
  const dir = path.join(root, contractsDir)
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => fs.existsSync(path.join(dir, name, "locales", `${BASE_LOCALE}.json`)))
    .sort()
}

export function readLocale(root, namespace, locale, contractsDir = DEFAULT_CONTRACTS_DIR) {
  const file = path.join(root, contractsDir, namespace, "locales", `${locale}.json`)
  if (!fs.existsSync(file)) return { file, exists: false, keys: [] }
  const document = JSON.parse(fs.readFileSync(file, "utf8"))
  return { file, exists: true, keys: flattenKeys(document) }
}

export function loadBaseline(root, baselinePath = DEFAULT_BASELINE) {
  const file = path.join(root, baselinePath)
  if (!fs.existsSync(file)) return { allow: {}, why: "" }
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"))
  return { allow: parsed.allow ?? {}, why: parsed.why ?? "" }
}

/**
 * Compare one namespace against its baseline entry.
 *
 * `allowed` is `{ missing, extra }` for this locale, or undefined when the namespace is not
 * baselined at all — which means it must be at parity.
 */
export function evaluateNamespace({ namespace, locale, missing, extra, allowed }) {
  const allowMissing = allowed?.missing ?? 0
  const allowExtra = allowed?.extra ?? 0
  const findings = []
  if (missing.length > allowMissing) {
    findings.push({
      kind: "missing",
      namespace,
      locale,
      count: missing.length,
      allowed: allowMissing,
      keys: missing.slice(0, 5),
    })
  }
  if (extra.length > allowExtra) {
    findings.push({
      kind: "extra",
      namespace,
      locale,
      count: extra.length,
      allowed: allowExtra,
      keys: extra.slice(0, 5),
    })
  }
  const atBaseline = missing.length === allowMissing && extra.length === allowExtra
  const improved = (allowMissing > 0 && missing.length < allowMissing) || (allowExtra > 0 && extra.length < allowExtra)
  return {
    namespace,
    locale,
    missing: missing.length,
    extra: extra.length,
    allowedMissing: allowMissing,
    allowedExtra: allowExtra,
    status: findings.length > 0 ? "fail" : atBaseline && (allowMissing > 0 || allowExtra > 0) ? "baseline" : "ok",
    improved,
    findings,
  }
}

/** Whole-tree check. Returns results for every namespace and the findings that fail the run. */
export function checkTree({ root, contractsDir = DEFAULT_CONTRACTS_DIR, baselinePath = DEFAULT_BASELINE }) {
  const { allow, why } = loadBaseline(root, baselinePath)
  const namespaces = discoverNamespaces(root, contractsDir)
  const results = []
  const findings = []

  for (const namespace of namespaces) {
    const base = readLocale(root, namespace, BASE_LOCALE, contractsDir)
    for (const locale of COMPARED_LOCALES) {
      const other = readLocale(root, namespace, locale, contractsDir)
      if (!other.exists) {
        findings.push({ kind: "absent", namespace, locale, count: base.keys.length, allowed: 0, keys: [] })
        results.push({
          namespace,
          locale,
          missing: base.keys.length,
          extra: 0,
          allowedMissing: 0,
          allowedExtra: 0,
          status: "fail",
          improved: false,
          findings: [],
        })
        continue
      }
      const { missing, extra } = compareKeys(base.keys, other.keys)
      const result = evaluateNamespace({
        namespace,
        locale,
        missing,
        extra,
        allowed: allow[namespace]?.[locale],
      })
      results.push(result)
      findings.push(...result.findings)
    }
  }

  const stale = Object.keys(allow).filter((namespace) => !namespaces.includes(namespace))
  return { results, findings, stale, why, namespaces: namespaces.length }
}

/** One line per failing finding, naming the namespace, the locale and the count. */
export function summarizeFindings(finding) {
  if (finding.kind === "absent") {
    return [
      `${finding.namespace}: no ${finding.locale} locale file, while ${BASE_LOCALE} has ${finding.count} keys`,
      `cure: add packages/contracts/src/${finding.namespace}/locales/${finding.locale}.json, or record a baseline with a reason`,
    ]
  }
  const noun = finding.kind === "missing" ? "missing in" : "present in only"
  const lines = [
    `${finding.namespace}: ${finding.count} key(s) ${noun} ${finding.locale}, allowed ${finding.allowed}`,
  ]
  if (finding.keys.length > 0) lines.push(`first keys: ${finding.keys.join(", ")}`)
  lines.push(
    finding.kind === "missing"
      ? `cure: translate them in packages/contracts/src/${finding.namespace}/locales/${finding.locale}.json, or raise the recorded baseline with a reason`
      : `cure: remove them from packages/contracts/src/${finding.namespace}/locales/${finding.locale}.json, or add them to ${BASE_LOCALE}`,
  )
  return lines
}

function main() {
  const json = process.argv.includes("--json")
  const root = process.cwd()
  const { results, findings, stale, namespaces } = checkTree({ root })

  // A run that inspected nothing is not a pass. Discovery is a directory walk, so a moved
  // contracts directory, a wrong working directory or a changed locales layout yields zero
  // namespaces and zero findings — the same green line as a tree where everything is at parity.
  // This is the shape that let `tsc --noEmit` pass in apps/platform-web with `"files": []`.
  const nothingInspected = namespaces === 0

  if (json) {
    console.log(JSON.stringify({ namespaces, results, findings, stale, nothingInspected }, null, 2))
    process.exit(findings.length > 0 || stale.length > 0 || nothingInspected ? 1 : 0)
  }

  for (const result of results) {
    const label = `${result.namespace} [${result.locale}]`
    if (result.status === "fail") continue
    if (result.status === "baseline") {
      console.log(
        `ok   ${label}: ${result.missing} key(s) behind ${BASE_LOCALE}, at the recorded baseline (allowed ${result.allowedMissing})`,
      )
      continue
    }
    console.log(`ok   ${label}: at parity with ${BASE_LOCALE}`)
  }

  for (const result of results.filter((entry) => entry.improved)) {
    console.log(
      `ratchet ${result.namespace} [${result.locale}]: ${result.missing} key(s) behind, baseline allows ${result.allowedMissing} — lower it in ${DEFAULT_BASELINE}`,
    )
  }

  let failed = false
  if (nothingInspected) {
    failed = true
    console.error(`FAIL nothing was inspected: no namespace under ${DEFAULT_CONTRACTS_DIR} ships an ${BASE_LOCALE} locale file`)
    console.error(`     cure: run this from the repository root, and check that ${DEFAULT_CONTRACTS_DIR} still holds the locale namespaces`)
  }
  for (const finding of findings) {
    failed = true
    console.error(`FAIL ${finding.namespace} [${finding.locale}]`)
    for (const line of summarizeFindings(finding)) console.error(`     ${line}`)
  }
  for (const namespace of stale) {
    failed = true
    console.error(`FAIL ${DEFAULT_BASELINE} records ${namespace}, which no longer ships a ${BASE_LOCALE} locale file`)
    console.error(`     cure: remove it from the baseline`)
  }

  console.log(
    `${namespaces} namespace(s) compared, ${results.length} locale pair(s), ${findings.length} finding(s)`,
  )
  process.exit(failed ? 1 : 0)
}

if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) main()
