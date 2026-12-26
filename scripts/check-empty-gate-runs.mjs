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
 * Every gate script is discovered from the workflow steps that invoke it, then run from an empty
 * temporary directory: a script that reads nothing there must exit non-zero. A crash or a usage
 * error counts, because it is loud; the defect this guard exists for is the quiet success.
 *
 * Coverage is asserted, not assumed, in both directions:
 *   - it fails when it reads no workflow or action file, and when it discovers no gate at all;
 *   - it reads every regular file under .github/workflows and .github/actions, recursively, not
 *     just `*.yml` - a workflow named `*.yaml` is a workflow, and a gate invoked only from a
 *     composite action is a gate;
 *   - a gate not found at the repository root is resolved by suffix, so `node ./packages/db/scripts/
 *     x.mjs` and `( cd apps/web && node ./scripts/x.mjs )` name the same kind of thing as
 *     `node scripts/x.mjs`. No match is a missing script and fails; more than one is ambiguous and
 *     fails rather than guessing;
 *   - every step that mentions a path under `scripts/` must either invoke it with `node` or be
 *     declared in UNPARSED with its reason. That is the assertion that catches the invocation form
 *     nobody thought of: a gate that arrives as `pnpm exec`, a shell variable or `sh -c` trips this
 *     the day it lands, and the author gets a message naming their step instead of a silent pass. A
 *     widened regex only catches the forms we thought of.
 *
 * What it does not cover, on purpose: a script that needs arguments and, given an empty tree, dies
 * with a usage line - loud, and the gate steps call these scripts with no arguments anyway. Test
 * files are excluded from discovery: they are named explicitly in the `node --test` list, so a
 * deleted one fails the step rather than passing it.
 *
 * An exemption or a declaration is a line beside its reason. A blank reason fails the guard, an
 * entry nothing matches any more fails the guard, and a gate that is neither run nor exempt fails
 * it too, so neither list can grow quietly.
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
/** This guard is a gate in its own workflow, and it is the one gate that cannot be probed this way. */
const SELF = "scripts/check-empty-gate-runs.mjs"
const MIN_REASON = 40

/**
 * Scripts a workflow invokes directly but which are not gates: a classifier, a report, two
 * summarisers and a generator. Each reason is required, and a blank one is a failure - the reason
 * is the whole review of an exemption.
 */
export const EXEMPT = {
  "scripts/ci-tier.mjs":
    "a classifier, not a gate: with no diff on stdin it answers the fail-safe full tier, and scripts/ci-tier.mjs --check proves the scenarios and the workflow wiring instead",
  "scripts/deploy-startup-report.mjs":
    "a report, not a gate: deploy.yml runs it with `|| true` on purpose so it can never decide a deploy",
  "scripts/e2e-slowest.mjs":
    "a summariser: it reports the slowest specs from a Playwright JSON report and says so when there is none",
  "scripts/e2e-retries.mjs":
    "a reporter, not a gate: it names every retried test in a Playwright JSON report and says so when there is none, and it exits 0 on purpose so a retry cannot redden a green shard (#931)",
  "scripts/lint-report.mjs":
    "reads a lint JSON document on stdin and prints a budget table; with no stdin it waits, which is loud rather than green",
  "packages/db/scripts/check-i18n-columns.mjs":
    "resolves the repository from its own file path (import.meta.url), so the empty-directory probe cannot test it - it inspects the real tree wherever it is run from, and that also means a broken walk there would still exit 0: a gap named rather than hidden",
  "apps/web/scripts/generate-routes.mjs":
    "a generator, not a gate: the `Generated files are current` step in tests.yml compares git status either side of it, so this script's own exit code never decides anything",
}

/**
 * Steps that mention a path under `scripts/` without invoking it with `node`. Each entry names the
 * workflow and the path, so a stale one fails the guard rather than sitting there forever.
 */
export const UNPARSED = [
  {
    workflow: ".github/workflows/deploy.yml",
    mention: "scripts/generate-intl.ts",
    reason:
      "a comment in the deploy job explaining that both workers run this generator; no step invokes it from here, and the `Generated files are current` step in tests.yml is where its output is checked",
  },
  {
    workflow: ".github/workflows/merge-gate.yml",
    mention: ".github/scripts/merge-gate.cjs",
    reason:
      "loaded with `require` from inside the evaluation script, not run as a process, so an empty-tree run would say nothing; its rules are tested by .github/scripts/merge-gate.test.mjs on every head",
  },
  {
    workflow: ".github/workflows/mobile-emulator-preview.yml",
    mention: "apps/mobile/scripts/ci-emulator-run.sh",
    reason:
      "a shell runner that boots the emulator and drives Maestro, invoked with `bash`, not a tree-inspecting gate; it fails loudly when the emulator does not come up, which is the behaviour this rule wants",
  },
  {
    workflow: ".github/workflows/tests.yml",
    mention: "scripts/ci-check-run-publish.mjs",
    reason:
      "imported from inside the `Change tier` publish step, not run as a process, so an empty-tree run would say nothing about it; its retry rules, its 4xx boundary and its per-attempt log are tested by scripts/ci-check-run-publish.test.mjs in the unit job's `node --test` list (#2153)",
  },
  {
    workflow: ".github/workflows/tests.yml",
    mention: "apps/mobile/scripts/generate-openapi-client.ts",
    reason:
      "named in a comment as a scaffold that throws `not implemented yet`; the step deliberately does not run it, so there is nothing to guard and nothing to inspect",
  },
  {
    workflow: ".github/workflows/tests.yml",
    mention: "scripts/int-shard-plan.mjs",
    reason:
      "named in comments that explain the shard plan; the steps that actually run it invoke it with `node` and are discovered as gates, so the mentions are prose rather than invocations",
  },
  {
    workflow: ".github/workflows/tests.yml",
    mention: "scripts/e2e-shard-plan.mjs",
    reason:
      "named in a comment above the e2e shard steps; the steps that run it invoke it with `node` and are discovered as gates, so this mention is prose rather than an invocation",
  },
]

/** A path under a `scripts/` directory, wherever that directory sits in the tree. */
const SCRIPT_PATH = /((?:[\w.@-]+\/)*scripts\/[A-Za-z0-9._-]+\.(?:mjs|cjs|js|ts|sh))(?![A-Za-z0-9._-])/g

/** The script paths one step invokes with `node`, on a line that names `node`. */
export function nodeInvoked(text) {
  const found = new Set()
  for (const line of text.split("\n")) {
    if (!/\bnode\b/.test(line)) continue
    for (const match of line.matchAll(SCRIPT_PATH)) found.add(match[1].replace(/^\.\//, ""))
  }
  return found
}

/** Every script path a block of text mentions, whether or not it invokes it. */
export function mentioned(text) {
  return new Set([...text.matchAll(SCRIPT_PATH)].map((match) => match[1].replace(/^\.\//, "")))
}

/**
 * A workflow file split into steps. A step starts at a list item whose first key is name, uses, run
 * or id, at the indentation of the first such item in the file - so a nested `- ` inside a run block
 * does not split one.
 */
export function steps(text) {
  const lines = text.split("\n")
  const starts = []
  let indent = null
  lines.forEach((line, index) => {
    const match = line.match(/^(\s*)-\s+(name|uses|run|id):/)
    if (!match) return
    if (indent === null) indent = match[1].length
    if (match[1].length === indent) starts.push(index)
  })
  return starts.map((start, index) => lines.slice(start, starts[index + 1] ?? lines.length).join("\n"))
}

/** The script paths a set of workflow or action files invokes with `node`, minus test files. */
export function gateScripts(workflowTexts) {
  const found = new Set()
  for (const text of workflowTexts) {
    for (const rel of nodeInvoked(text)) {
      if (!rel.includes(".test.")) found.add(rel)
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

/** What the guard can see: the files it read, the gates they invoke, and any gate it cannot place. */
export function discover(root) {
  const files = workflowFiles(root)
  const texts = files.map((file) => ({ rel: relative(root, file).split("\\").join("/"), text: readFileSync(file, "utf8") }))
  const invoked = gateScripts(texts.map((entry) => entry.text))
  const gates = []
  const missing = []
  const ambiguous = []
  for (const rel of invoked) {
    const { resolved, ambiguous: matches } = resolveGate(root, rel)
    if (resolved) gates.push(resolved)
    else if (matches.length > 1) ambiguous.push({ rel, matches })
    else missing.push(rel)
  }
  const unaccounted = []
  for (const { rel: workflow, text } of texts) {
    for (const step of steps(text)) {
      const mentions = mentioned(step)
      if (mentions.size === 0) continue
      const invokedHere = [...nodeInvoked(step)]
      for (const mention of mentions) {
        if (mention.includes(".test.")) continue
        if (invokedHere.some((path) => path.endsWith(mention) || mention.endsWith(path))) continue
        unaccounted.push({ workflow, mention })
      }
    }
  }
  return { files: texts.map((entry) => entry.rel), gates: gates.sort(), missing, ambiguous, unaccounted }
}

/** The guard's own coverage, held to the rule it applies to everything else. */
export function coverageFailures({ files, gates, missing, ambiguous = [], unaccounted = [] }, declared = UNPARSED) {
  const failures = []
  if (files.length === 0) {
    failures.push(
      `nothing was inspected: no file under ${WORKFLOW_DIRS.join(" or ")} - a run that read no workflow cannot say any gate is guarded`,
    )
  }
  if (gates.length === 0) {
    failures.push(
      "nothing was inspected: no workflow or action invokes a script under scripts/ with node - the enumeration is wrong, not the tree",
    )
  }
  for (const rel of missing) {
    failures.push(`${rel}: a workflow invokes it, but no such script is in the tree - a missing script must not read as a guarded gate`)
  }
  for (const { rel, matches } of ambiguous) {
    failures.push(`${rel}: invoked by a workflow and matches ${matches.join(", ")} - ambiguous, so say which one the step runs`)
  }
  const key = (workflow, mention) => `${workflow}\u0000${mention}`
  const declaredKeys = new Set(declared.map((entry) => key(entry.workflow, entry.mention)))
  for (const { workflow, mention } of unaccounted) {
    if (declaredKeys.has(key(workflow, mention))) continue
    failures.push(
      `${workflow}: a step mentions ${mention} without invoking it with node - either invoke it with node so it is guarded, ` +
        "or declare it in UNPARSED with the reason it is not a gate",
    )
  }
  const unaccountedKeys = new Set(unaccounted.map((entry) => key(entry.workflow, entry.mention)))
  for (const entry of declared) {
    if (!unaccountedKeys.has(key(entry.workflow, entry.mention))) {
      failures.push(
        `${entry.workflow}: declares ${entry.mention} unparseable, but no step matches that - a stale declaration hides the next one`,
      )
    }
    if (typeof entry.reason !== "string" || entry.reason.trim().length < MIN_REASON) {
      failures.push(`${entry.workflow}: declares ${entry.mention} with no reason worth the name - write the sentence, or invoke it with node`)
    }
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
  const { files, gates, missing, ambiguous, unaccounted } = discover(ROOT)
  // Exempt scripts are not run: their exit code is not what the rule is about, and one of them
  // reads stdin, so running it would only spend the timeout.
  // The guard is not run against itself: it resolves the repository from its own path, so a run from
  // an empty directory would inspect the real tree and then run every gate again, one level deeper.
  // Its own coverage is asserted by its test file and by the wiring assertion there, which is the only
  // place a self-check can live - a guard that is not invoked never runs.
  const measured = gates.filter((rel) => rel !== SELF)
  const results = measured.filter((rel) => !(rel in EXEMPT) && !missing.includes(rel)).map((rel) => runGate(ROOT, rel))
  const failures = [...coverageFailures({ files, gates, missing, ambiguous, unaccounted }), ...evaluate(measured, results, EXEMPT)]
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
      `${Object.keys(EXEMPT).length} exempt, ${UNPARSED.length} unparseable step(s) declared - all with a reason`,
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
