import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

import {
  EXEMPT,
  UNPARSED,
  coverageFailures,
  discover,
  evaluate,
  gateScripts,
  mentioned,
  nodeInvoked,
  resolveGate,
  runGate,
  steps,
} from "./check-empty-gate-runs.mjs"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")

const WORKFLOW = `
      - run: node ./scripts/check-translation-parity.mjs
      - run: node scripts/check-tsc-project-builds.mjs
      - run: printf '%s\\n' "$files" | node scripts/ci-tier.mjs | tee -a "$GITHUB_OUTPUT"
      - run: node --test scripts/check-empty-gate-runs.test.mjs
      - run: node ./packages/db/scripts/check-i18n-columns.mjs
      - run: pnpm exec tsx scripts/compiled-later.ts
`

test("node invocations are gates wherever the scripts directory sits, and test files are not", () => {
  assert.deepEqual(gateScripts([WORKFLOW]), [
    "packages/db/scripts/check-i18n-columns.mjs",
    "scripts/check-translation-parity.mjs",
    "scripts/check-tsc-project-builds.mjs",
    "scripts/ci-tier.mjs",
  ].sort())
})

test("a mention that is not a node invocation is still a mention, and a json path is neither", () => {
  const step = "      - run: pnpm exec tsx scripts/compiled-later.ts && cp scripts/gate.json out.json"
  assert.deepEqual([...nodeInvoked(step)], [])
  assert.deepEqual([...mentioned(step)], ["scripts/compiled-later.ts"])
})

test("steps split at step list items and not at a nested list inside a run block", () => {
  const text = ["      - name: one", "        run: |", "          - not a step", "      - run: node scripts/a.mjs"].join("\n")
  const found = steps(text)
  assert.equal(found.length, 2)
  assert.match(found[1], /node scripts\/a\.mjs/)
})

/** A throwaway script that does exactly what the defect does: succeeds having read nothing. */
function fixture(body) {
  const dir = mkdtempSync(join(tmpdir(), "empty-gate-fixture-"))
  const file = join(dir, "gate.mjs")
  writeFileSync(file, body)
  return { dir, file }
}

test("a gate that exits 0 from an empty tree is a failure, proven with a real process", () => {
  const { dir } = fixture('console.log("0 finding(s)")\n')
  try {
    const direct = runGate(dir, "gate.mjs")
    assert.equal(direct.status, 0)
    assert.deepEqual(evaluate(["gate.mjs"], [direct], {}), [
      "gate.mjs: exited 0 from a directory holding nothing (last line: 0 finding(s)) - a gate that inspects nothing must fail, not report green",
    ])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("a gate that fails, crashes or never finishes is accepted as loud", () => {
  const failing = fixture("process.exit(1)\n")
  const crashing = fixture('throw new Error("no such file")\n')
  try {
    const results = [runGate(failing.dir, "gate.mjs"), runGate(crashing.dir, "gate.mjs")]
    assert.deepEqual(
      evaluate(["gate.mjs", "other.mjs"], [...results, { rel: "other.mjs", status: null, timedOut: true, tail: "" }], {}),
      [],
    )
  } finally {
    rmSync(failing.dir, { recursive: true, force: true })
    rmSync(crashing.dir, { recursive: true, force: true })
  }
})

test("an exemption with no reason worth the name fails, and so does a stale one", () => {
  const failures = evaluate(["scripts/check-test-assertions.mjs"], [], {
    "scripts/check-test-assertions.mjs": "  ",
    "scripts/gone.mjs": "a long enough reason that would be fine if the script were still a gate at all",
  })
  assert.equal(failures.length, 2)
  assert.match(failures[0], /no reason worth the name/)
  assert.match(failures[1], /stale exemption/)
})

test("every exemption and declaration shipped in the guard carries a reason", () => {
  for (const [rel, reason] of Object.entries(EXEMPT)) {
    assert.ok(typeof reason === "string" && reason.trim().length >= 40, `${rel} has no reason worth the name`)
  }
  for (const entry of UNPARSED) {
    assert.ok(entry.reason.trim().length >= 40, `${entry.workflow} ${entry.mention} has no reason worth the name`)
  }
})

test("the guard's own coverage fails on zero files, zero gates, a missing script and an ambiguous one", () => {
  const empty = coverageFailures({ files: [], gates: [], missing: [] }, [])
  assert.equal(empty.length, 2)
  assert.match(empty[0], /nothing was inspected: no file under/)
  assert.match(empty[1], /nothing was inspected: no workflow or action invokes a script/)

  const missing = coverageFailures({ files: ["a.yml"], gates: ["scripts/gone.mjs"], missing: ["scripts/gone.mjs"] }, [])
  assert.equal(missing.length, 1)
  assert.match(missing[0], /no such script is in the tree/)

  const ambiguous = coverageFailures({
    files: ["a.yml"],
    gates: ["scripts/dup.mjs"],
    missing: [],
    ambiguous: [{ rel: "scripts/dup.mjs", matches: ["apps/a/scripts/dup.mjs", "apps/b/scripts/dup.mjs"] }],
  }, [])
  assert.equal(ambiguous.length, 1)
  assert.match(ambiguous[0], /ambiguous/)
})

test("a step that mentions a script without node must be declared, and a stale declaration fails", () => {
  const unaccounted = [{ workflow: ".github/workflows/x.yml", mention: "scripts/compiled-later.ts" }]
  const base = { files: ["a.yml"], gates: ["scripts/a.mjs"], missing: [] }
  const reason = "a long enough reason to pass the floor, describing why this step is not a gate"

  const undeclared = coverageFailures({ ...base, unaccounted }, [])
  assert.equal(undeclared.length, 1)
  assert.match(undeclared[0], /mentions scripts\/compiled-later\.ts without invoking it with node/)

  const declared = coverageFailures({ ...base, unaccounted }, [
    { workflow: ".github/workflows/x.yml", mention: "scripts/compiled-later.ts", reason },
  ])
  assert.deepEqual(declared, [])

  const stale = coverageFailures({ ...base, unaccounted: [] }, [
    { workflow: ".github/workflows/x.yml", mention: "scripts/compiled-later.ts", reason },
  ])
  assert.equal(stale.length, 1)
  assert.match(stale[0], /stale declaration/)
})

test("enumeration reads every file under workflows and actions, not only .yml, and follows a composite action", () => {
  const root = mkdtempSync(join(tmpdir(), "gate-root-"))
  try {
    mkdirSync(join(root, ".github", "workflows"), { recursive: true })
    mkdirSync(join(root, ".github", "actions", "setup", "nested"), { recursive: true })
    mkdirSync(join(root, "apps", "web", "scripts"), { recursive: true })
    mkdirSync(join(root, "packages", "db", "scripts"), { recursive: true })
    mkdirSync(join(root, "scripts"), { recursive: true })
    writeFileSync(join(root, ".github", "workflows", "a.yaml"), "- run: node ./scripts/from-yaml.mjs\n")
    writeFileSync(join(root, ".github", "actions", "setup", "nested", "action.yml"), "- run: node ./scripts/from-action.mjs\n")
    writeFileSync(join(root, ".github", "workflows", "b.yml"), "- run: ( cd apps/web && node ./scripts/generate-routes.mjs )\n")
    writeFileSync(join(root, ".github", "workflows", "c.yml"), "- run: pnpm exec tsx packages/db/scripts/compiled.ts\n")
    writeFileSync(join(root, "scripts", "from-yaml.mjs"), "process.exit(1)\n")
    writeFileSync(join(root, "scripts", "from-action.mjs"), "process.exit(1)\n")
    writeFileSync(join(root, "apps", "web", "scripts", "generate-routes.mjs"), "process.exit(0)\n")
    writeFileSync(join(root, "packages", "db", "scripts", "compiled.ts"), "process.exit(1)\n")

    const found = discover(root)
    assert.deepEqual(found.files, [
      ".github/actions/setup/nested/action.yml",
      ".github/workflows/a.yaml",
      ".github/workflows/b.yml",
      ".github/workflows/c.yml",
    ])
    assert.deepEqual(found.gates, ["apps/web/scripts/generate-routes.mjs", "scripts/from-action.mjs", "scripts/from-yaml.mjs"])
    assert.deepEqual(found.missing, [])
    assert.deepEqual(found.unaccounted, [{ workflow: ".github/workflows/c.yml", mention: "packages/db/scripts/compiled.ts" }])
    assert.equal(resolveGate(root, "scripts/generate-routes.mjs").resolved, "apps/web/scripts/generate-routes.mjs")
    assert.equal(resolveGate(root, "scripts/nowhere.mjs").resolved, null)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test("the real tree is enumerated completely, every gate is placed, and every mention is accounted for", () => {
  const found = discover(ROOT)
  assert.ok(found.files.length >= 10, `expected the workflow tree, read ${found.files.length} files`)
  assert.ok(found.gates.length >= 20, `expected the gates, found ${found.gates.length}`)
  assert.deepEqual(found.missing, [])
  assert.deepEqual(found.ambiguous, [])
  assert.deepEqual(coverageFailures(found), [], "every unaccounted mention must be declared in UNPARSED")
})

test("the guard is a workflow step, not only an entry in the node --test list", () => {
  // A guard cannot fail on its own absence: if nothing invokes it, it never runs. This test does run,
  // inside the node --test list, so the assertion lives here - the day somebody deletes the step,
  // this fails and says so.
  const testsYaml = readFileSync(join(ROOT, ".github", "workflows", "tests.yml"), "utf8")
  assert.match(
    testsYaml,
    /^\s*-\s*run: node \.\/scripts\/check-empty-gate-runs\.mjs$/m,
    "tests.yml must run node ./scripts/check-empty-gate-runs.mjs as a step; a guard in the test list only is inert",
  )
})
