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
 * The API does not read the contracts locale files. Each server module keeps its own copy of the
 * `errors` block, copied by hand — `AGENTS.md:241` documents the command — and nothing compared the
 * two until this guard. On 26 Dec 2026 the Arabic copy of `sales-order` still said "أوامر الشراء"
 * (purchase orders) after #2183 and #2187 fixed exactly those strings in contracts: the fix shipped,
 * every check passed, and no user saw it (#2189).
 *
 * What this compares: for each module under the server intl directory, its `errors` block against the
 * contracts `errors` block for the same module, keys **and** values, both directions, with strict
 * string equality. No trimming, no normalisation, no tolerance for punctuation: these files are
 * defined as copies, so a difference is drift by definition and never a judgement call about copy.
 */
export const SERVER_INTL_DIR = "apps/server/src/api/intl/locales"

/**
 * Server modules that have no contracts `errors` block to copy from. Every entry is a real exemption
 * with its reason written here rather than implied by a path filter, so a reader can audit the list.
 * A module that gains a contracts block must be removed from this list in the same pull request, and
 * the guard fails until it is.
 */
export const SERVER_COPY_EXEMPT = {
  admin: "platform-admin refusals, served by the platform app; no contracts namespace of this name ships an errors block",
  auth: "auth refusals, served before any module copy exists; no contracts namespace of this name ships an errors block",
  entitlement: "entitlement refusals; no contracts namespace of this name ships an errors block",
  otp: "one-time-code refusals; no contracts namespace of this name ships an errors block",
  sidebar: "ships an empty errors block today and has no contracts counterpart; an emptied copy is caught by the missing-key rule the moment contracts gains one",
  users: "user-admin refusals, served by the platform app; no contracts namespace of this name ships an errors block",
}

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

/** Every server intl module directory that ships a base-locale file, sorted by name. */
export function discoverServerCopyModules(root, serverIntlDir = SERVER_INTL_DIR) {
  const dir = path.join(root, serverIntlDir)
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => fs.existsSync(path.join(dir, name, `${BASE_LOCALE}.json`)))
    .sort()
}

/** The `errors` block of a locale document, or an empty block when the file or the block is absent. */
export function readErrorsBlock(file) {
  if (!fs.existsSync(file)) return { file, exists: false, errors: {} }
  const document = JSON.parse(fs.readFileSync(file, "utf8"))
  const errors = document?.errors
  const usable = errors !== null && typeof errors === "object" && !Array.isArray(errors)
  return { file, exists: true, errors: usable ? errors : {} }
}

/**
 * Differences between a contracts `errors` block and the server copy of it.
 *
 * `missing` is a key the copy lacks, `extra` a key it carries that contracts does not, and
 * `differing` a key present on both sides whose strings are not strictly equal. All three are drift:
 * a missing key is a refusal with no message, an extra key is a message the module still sends, and
 * a differing value is the shape that let a wrong noun survive a green build.
 */
export function compareErrorCopies(contractsErrors, serverErrors) {
  const contractsKeys = Object.keys(contractsErrors).sort()
  const serverKeys = Object.keys(serverErrors).sort()
  const { missing, extra } = compareKeys(contractsKeys, serverKeys)
  const differing = contractsKeys.filter(
    (key) => Object.hasOwn(serverErrors, key) && serverErrors[key] !== contractsErrors[key],
  )
  return { missing, extra, differing }
}

/** Compare one module's copy against contracts, both locales, honouring the exemption list. */
export function checkServerCopies({
  root,
  contractsDir = DEFAULT_CONTRACTS_DIR,
  serverIntlDir = SERVER_INTL_DIR,
  exempt = SERVER_COPY_EXEMPT,
}) {
  const dirExists = fs.existsSync(path.join(root, serverIntlDir))
  const modules = discoverServerCopyModules(root, serverIntlDir)
  const results = []
  const findings = []

  for (const module of modules) {
    const contractsBase = readErrorsBlock(path.join(root, contractsDir, module, "locales", `${BASE_LOCALE}.json`))
    const hasContractsBlock = contractsBase.exists && Object.keys(contractsBase.errors).length > 0
    const isExempt = Object.hasOwn(exempt, module)

    if (isExempt && hasContractsBlock) {
      findings.push({
        kind: "exempted-with-contracts",
        module,
        locale: BASE_LOCALE,
        count: Object.keys(contractsBase.errors).length,
        keys: [],
      })
      results.push({ module, status: "fail", missing: 0, extra: 0, differing: 0, exempt: true })
      continue
    }
    if (!isExempt && !hasContractsBlock) {
      const serverBase = readErrorsBlock(path.join(root, serverIntlDir, module, `${BASE_LOCALE}.json`))
      findings.push({
        kind: "unexempted",
        module,
        locale: BASE_LOCALE,
        count: Object.keys(serverBase.errors).length,
        keys: [],
      })
      results.push({ module, status: "fail", missing: 0, extra: 0, differing: 0, exempt: false })
      continue
    }
    if (isExempt) {
      results.push({ module, status: "exempt", missing: 0, extra: 0, differing: 0, exempt: true })
      continue
    }

    for (const locale of [BASE_LOCALE, ...COMPARED_LOCALES]) {
      const server = readErrorsBlock(path.join(root, serverIntlDir, module, `${locale}.json`))
      const contracts = readErrorsBlock(path.join(root, contractsDir, module, "locales", `${locale}.json`))
      if (!server.exists) {
        findings.push({ kind: "absent", module, locale, count: Object.keys(contracts.errors).length, keys: [] })
        results.push({
          module,
          locale,
          status: "fail",
          missing: Object.keys(contracts.errors).length,
          extra: 0,
          differing: 0,
          exempt: false,
        })
        continue
      }
      const { missing, extra, differing } = compareErrorCopies(contracts.errors, server.errors)
      for (const [kind, keys] of [["missing", missing], ["extra", extra], ["differing", differing]]) {
        if (keys.length > 0) findings.push({ kind, module, locale, count: keys.length, keys: keys.slice(0, 5) })
      }
      results.push({
        module,
        locale,
        status: missing.length + extra.length + differing.length > 0 ? "fail" : "ok",
        missing: missing.length,
        extra: extra.length,
        differing: differing.length,
        exempt: false,
      })
    }
  }

  // Only meaningful in a tree that actually ships copies: a partial tree (the unit tests build one)
  // has no modules at all, and reporting every exemption stale there would be noise, not a finding.
  const staleExempt = dirExists ? Object.keys(exempt).filter((module) => !modules.includes(module)) : []
  return { dirExists, modules: modules.length, results, findings, staleExempt }
}

/** One line per failing copy finding, naming the module, the locale, the kind and the count. */
export function summarizeCopyFinding(finding) {
  if (finding.kind === "unexempted") {
    return [
      `${finding.module}: the server errors copy has ${finding.count} key(s) and no contracts block to copy from, and it is not on SERVER_COPY_EXEMPT`,
      `cure: add an entry to SERVER_COPY_EXEMPT with the reason it stands alone, or give ${finding.module} a contracts errors block`,
    ]
  }
  if (finding.kind === "exempted-with-contracts") {
    return [
      `${finding.module}: on SERVER_COPY_EXEMPT, but contracts now ships ${finding.count} error key(s) for it`,
      `cure: remove ${finding.module} from SERVER_COPY_EXEMPT in this pull request and re-copy the block`,
    ]
  }
  if (finding.kind === "absent") {
    return [
      `${finding.module}: no ${finding.locale} server copy, while contracts has ${finding.count} error key(s)`,
      `cure: add ${SERVER_INTL_DIR}/${finding.module}/${finding.locale}.json with the contracts errors block`,
    ]
  }
  const noun = {
    missing: "missing from",
    extra: "present only in",
    differing: "differing in value from",
  }[finding.kind]
  const lines = [`${finding.module} [${finding.locale}]: ${finding.count} error key(s) ${noun} the contracts copy`]
  if (finding.keys.length > 0) lines.push(`first keys: ${finding.keys.join(", ")}`)
  lines.push(
    `cure: replace only the errors block in ${SERVER_INTL_DIR}/${finding.module}/${finding.locale}.json with the contracts errors block from packages/contracts/src/${finding.module}/locales/${finding.locale}.json — copy the values in rather than overwriting the file, which carries other blocks this guard does not compare — or add a missing key to contracts first if the server is the only caller`,
  )
  return lines
}

function main() {
  const json = process.argv.includes("--json")
  const root = process.cwd()
  const { results, findings, stale, namespaces } = checkTree({ root })
  const copies = checkServerCopies({ root })

  // A run that inspected nothing is not a pass. Discovery is a directory walk, so a moved
  // contracts directory, a wrong working directory or a changed locales layout yields zero
  // namespaces and zero findings — the same green line as a tree where everything is at parity.
  // This is the shape that let `tsc --noEmit` pass in apps/platform-web with `"files": []`.
  const nothingInspected = namespaces === 0
  // A tree with no server intl directory at all is a partial checkout (the unit tests build one);
  // a tree that HAS the directory and yields no module is a moved or emptied copy tree, and that is
  // the failure the copy half of this guard exists to catch.
  const noCopiesInspected = copies.dirExists && copies.modules === 0

  if (json) {
    console.log(
      JSON.stringify({ namespaces, results, findings, stale, nothingInspected, copies, noCopiesInspected }, null, 2),
    )
    process.exit(
      findings.length > 0 ||
        stale.length > 0 ||
        nothingInspected ||
        copies.findings.length > 0 ||
        copies.staleExempt.length > 0 ||
        noCopiesInspected
        ? 1
        : 0,
    )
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

  for (const result of copies.results) {
    if (result.status === "ok") continue
    if (result.status === "exempt") {
      console.log(`ok   copy ${result.module}: exempt, no contracts errors block to copy from`)
    }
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
  if (noCopiesInspected) {
    failed = true
    console.error(`FAIL nothing was inspected: no module under ${SERVER_INTL_DIR} ships an ${BASE_LOCALE} copy`)
    console.error(`     cure: run this from the repository root, and check that ${SERVER_INTL_DIR} still holds the module copies`)
  }
  for (const finding of copies.findings) {
    failed = true
    console.error(`FAIL copy ${finding.module} [${finding.locale}] ${finding.kind}`)
    for (const line of summarizeCopyFinding(finding)) console.error(`     ${line}`)
  }
  for (const module of copies.staleExempt) {
    failed = true
    console.error(`FAIL SERVER_COPY_EXEMPT records ${module}, which no longer ships a server ${BASE_LOCALE} copy`)
    console.error(`     cure: remove it from SERVER_COPY_EXEMPT`)
  }
  for (const namespace of stale) {
    failed = true
    console.error(`FAIL ${DEFAULT_BASELINE} records ${namespace}, which no longer ships a ${BASE_LOCALE} locale file`)
    console.error(`     cure: remove it from the baseline`)
  }

  console.log(
    `${namespaces} namespace(s) compared, ${results.length} locale pair(s), ${findings.length} finding(s)`,
  )
  console.log(
    `${copies.modules} server copy module(s) compared, ${copies.findings.length} copy finding(s), ${Object.keys(SERVER_COPY_EXEMPT).length} exempt`,
  )
  process.exit(failed ? 1 : 0)
}

if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) main()
