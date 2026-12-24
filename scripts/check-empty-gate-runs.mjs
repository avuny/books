#!/usr/bin/env node
/**
 * A gate that inspects nothing must not report green (#2119).
 *
 * This is the family rule behind two guards that shipped separately: the translation-parity check
 * that reported "0 namespace(s) compared, 0 finding(s)" when the contracts directory moved, and the
 * `tsc --noEmit` that checked nothing because its tsconfig listed no files. #2111 cured those two.
 * The audit for #2119 found the same defect twice more - `--passWithNoTests` on three suites CI
 * gates, and this repo's own `check-test-assertions.mjs`, which reported a clean scan over zero
 * source files and exited 0 from a directory holding no source.
 *
 * Every gate script is discovered the same way the workflow invokes it, then run from an empty
 * temporary directory: a script that reads nothing there must exit non-zero. A crash or a usage
 * error counts, because it is loud; the defect this guard exists for is the quiet success.
 *
 * The guard is held to its own rule in both directions, because a guard with a hole in its coverage
 * is the same defect one level up:
 *   - it fails when it reads no workflow or action file, and when it discovers no gate at all;
 *   - it reads every regular file under .github/workflows and .github/actions, not just `*.yml`,
 *     and walks those directories recursively - a gate invoked only from a composite action is a
 *     gate, and a workflow named `*.yaml` is a workflow;
 *   - a workflow that invokes a script which is not in the tree is a failure, so a typo cannot
 *     become a phantom gate that "passes" by crashing.
 *
 * What it does not cover, on purpose: a script that needs arguments and, given an empty tree, dies
 * with a usage line - loud, and the gate steps call these scripts with no arguments anyway. Test
 * files are excluded too: they are named explicitly in the `node --test` list, so a deleted one
 * fails the step rather than passing it. A script invoked through `pnpm exec`, a shell variable or
 * `sh -c` is invisible here; the `node <path>` form is what this reads.
 *
 * An exemption is a line in EXEMPT beside its reason. A blank reason fails the guard, an exemption
 * for a script that is no longer a gate fails the guard, and a gate that is neither run nor exempt
 * fails it too, so the list cannot grow quietly and a new gate cannot arrive unguarded.
 *
 * Usage: node scripts/check-empty-gate-runs.mjs
 */
import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, relative } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const WORKFLOW_DIRS = [".github/workflows", ".github/actions"]
const TIMEOUT_MS = 20000

/**
 * Scripts a workflow invokes directly but which are not gates: a classifier, a report and two
 * summarisers. Each reason is required, and a blank one is a failure - the reason is the whole
 * review of an exemption.
 */
export const EXEMPT = {
  "scripts/ci-tier.mjs":
    "a classifier, not a gate: with no diff on stdin it answers the fail-safe full tier, and scripts/ci-tier.mjs --check proves the scenarios and the workflow wiring instead",
  "scripts/deploy-startup-report.mjs":
    "a report, not a gate: deploy.yml runs it with `|| true` on purpose so it can never decide a deploy",
  "scripts/e2e-slowest.mjs":
    "a summariser: it reports the slowest specs from a Playwright JSON report and says so when there is none",
  "apps/web/scripts/generate-routes.mjs":
    "a generator, not a gate: the `Generated files are current` step in tests.yml compares git status either side of it, so this script's own exit code never decides anything",
  "scripts/lint-report.mjs":
    "reads a lint JSON document on stdin and prints a budget table; with no stdin it waits, which is loud rather than green",
}

const MIN_REASON = 40

/** Every regular file under the workflow and action directories, whatever its extension. */
export function workflowFiles(root, dirs = WORKFLOW_DIRS) {
  const found = []
  const walk = (at) => {
    let entries
    try {
      entries = readdirSync(at, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const child = join(at, entry.name)
      if (entry.isDirectory()) walk(child)
      else if (entry.isFile()) found.push(child)
    }
  }
  for (const rel of dirs) walk(join(root, rel))
  return found.sort()
}

/** The script paths a set of workflow or action files invokes, in `scripts/` and `.github/scripts/`. */
export function gateScripts(workflowTexts) {
  const found = new Set()
  for (const text of workflowTexts) {
    for (const match of text.matchAll(/node\s+(?:\.\/)?((?:\.github\/)?scripts\/[A-Za-z0-9._-]+\.(?:mjs|cjs|js))/g)) {
      const rel = match[1].replace(/^\.\//, "")
      if (rel.includes(".test.")) continue
      found.add(rel)
    }
  }
  return [...found].sort()
}

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", ".turbo", "coverage", "playwright-report", "test-results"])

/** Every file in the tree whose path ends with `suffix`, so a package-relative invocation resolves. */
function filesEndingWith(root, suffix, at = root, found = []) {
  let entries
  try {
    entries = readdirSync(at, { withFileTypes: true })
  } catch {
    return found
  }
  for (const entry of entries) {
    const child = join(at, entry.name)
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) filesEndingWith(root, suffix, child, found)
    } else if (child.split("\\").join("/").endsWith(`/${suffix}`)) {
      found.push(relative(root, child).split("\\").join("/"))
    }
  }
  return found
}

/**
 * Where a gate actually lives. A step can invoke `node ./scripts/x.mjs` from inside a package
 * directory (`( cd apps/web && node ./scripts/generate-routes.mjs )`), so the same text names a
 * different file depending on the step's working directory. Resolving by suffix keeps that honest:
 * one match is the gate, no match is a missing script, and more than one is ambiguous and fails
 * rather than guessing.
 */
export function resolveGate(root, rel) {
  if (existsSync(join(root, rel))) return { resolved: rel, ambiguous: [] }
  const candidates = filesEndingWith(root, rel)
  if (candidates.length === 1) return { resolved: candidates[0], ambiguous: [] }
  return { resolved: null, ambiguous: candidates }
}

/** What the guard can see: the files it read, the gates they invoke, and any gate it cannot place. */
export function discover(root) {
  const files = workflowFiles(root)
  const invoked = gateScripts(files.map((file) => readFileSync(file, "utf8")))
  const gates = []
  const missing = []
  const ambiguous = []
  for (const rel of invoked) {
    const { resolved, ambiguous: matches } = resolveGate(root, rel)
    if (resolved) gates.push(resolved)
    else if (matches.length > 1) ambiguous.push({ rel, matches })
    else missing.push(rel)
  }
  return { files: files.map((file) => relative(root, file).split("\\").join("/")), gates: gates.sort(), missing, ambiguous }
}

/** The guard's own coverage, held to the rule it applies to everything else. */
export function coverageFailures({ files, gates, missing, ambiguous = [] }) {
  const failures = []
  if (files.length === 0) {
    failures.push(
      `nothing was inspected: no file under ${WORKFLOW_DIRS.join(" or ")} - a run that read no workflow cannot say any gate is guarded`,
    )
  }
  if (gates.length === 0) {
    failures.push(
      "nothing was inspected: no workflow or action invokes a script under scripts/ - the enumeration is wrong, not the tree",
    )
  }
  for (const rel of missing) {
    failures.push(`${rel}: a workflow invokes it, but no such script is in the tree - a missing script must not read as a guarded gate`)
  }
  for (const { rel, matches } of ambiguous) {
    failures.push(`${rel}: invoked by a workflow and matches ${matches.join(", ")} - ambiguous, so say which one the step runs`)
  }
  return failures
}

/** Run one script from an empty directory and report how it left. */
export function runGate(root, rel) {
  const dir = mkdtempSync(join(tmpdir(), "empty-gate-"))
  try {
    const result = spawnSync(process.execPath, [join(root, rel)], {
      cwd: dir,
      input: "",
      encoding: "utf8",
      timeout: TIMEOUT_MS,
    })
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim()
    return {
      rel,
      status: result.status,
      timedOut: result.signal === "SIGTERM" || result.error?.code === "ETIMEDOUT",
      tail: output.split("\n").filter(Boolean).pop() ?? "",
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * The rule, applied to measured results. Exported so the test can prove the red direction without
 * needing a broken gate to exist in the tree.
 */
export function evaluate(gates, results, exempt = EXEMPT) {
  const failures = []
  const byRel = new Map(results.map((result) => [result.rel, result]))
  for (const [rel, reason] of Object.entries(exempt)) {
    if (!gates.includes(rel)) {
      failures.push(`${rel}: exempt, but no workflow invokes it - a stale exemption hides the next gate with that name`)
    }
    if (typeof reason !== "string" || reason.trim().length < MIN_REASON) {
      failures.push(`${rel}: exempt with no reason worth the name - write the sentence that justifies it, or guard the script`)
    }
  }
  for (const rel of gates) {
    if (rel in exempt) continue
    const result = byRel.get(rel)
    if (!result) {
      failures.push(`${rel}: not run`)
      continue
    }
    if (result.timedOut) continue
    if (result.status === 0) {
      failures.push(
        `${rel}: exited 0 from a directory holding nothing (last line: ${result.tail || "(silent)"}) - ` +
          "a gate that inspects nothing must fail, not report green",
      )
    }
  }
  return failures
}

function main() {
  const { files, gates, missing, ambiguous } = discover(ROOT)
  // Exempt scripts are not run: their exit code is not what the rule is about, and one of them
  // reads stdin, so running it would only spend the timeout.
  const results = gates.filter((rel) => !(rel in EXEMPT) && !missing.includes(rel)).map((rel) => runGate(ROOT, rel))
  const failures = [...coverageFailures({ files, gates, missing, ambiguous }), ...evaluate(gates, results, EXEMPT)]
  for (const result of results) {
    const state = result.timedOut ? "loud" : result.status === 0 ? "GREEN" : "loud"
    console.log(`  ${state.padEnd(5)} ${result.rel}${result.timedOut ? " (did not finish; loud)" : ` (exit ${result.status})`}`)
  }
  if (failures.length > 0) {
    for (const failure of failures) console.error(`FAIL ${failure}`)
    process.exit(1)
  }
  console.log(
    `empty-gate-runs: ${files.length} workflow/action file(s) read, ${gates.length} gate script(s) fail loudly on an empty tree, ` +
      `${Object.keys(EXEMPT).length} exempt with a reason`,
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
