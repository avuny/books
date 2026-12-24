import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"

import { EXEMPT, evaluate, gateScripts, runGate } from "./check-empty-gate-runs.mjs"

const WORKFLOW = `
      - run: node ./scripts/check-translation-parity.mjs
      - run: node scripts/check-tsc-project-builds.mjs
      - run: printf '%s\\n' "$files" | node scripts/ci-tier.mjs | tee -a "$GITHUB_OUTPUT"
      - run: node --test scripts/check-empty-gate-runs.test.mjs
`

test("every script a workflow invokes directly is a gate, and test files are not", () => {
  assert.deepEqual(gateScripts([WORKFLOW]), ["scripts/check-translation-parity.mjs", "scripts/check-tsc-project-builds.mjs", "scripts/ci-tier.mjs"].sort())
})

/** A throwaway script that does exactly what the defect does: succeeds having read nothing. */
function fixture(body) {
  const dir = mkdtempSync(join(tmpdir(), "empty-gate-fixture-"))
  const file = join(dir, "gate.mjs")
  writeFileSync(file, body)
  return { dir, file }
}

test("a gate that exits 0 from an empty tree is a failure, proven with a real process", () => {
  const { dir, file } = fixture('console.log("0 finding(s)")\n')
  try {
    const result = runGate(join(dir, ".."), `${dir.split("/").pop()}/gate.mjs`)
    // runGate resolves against a root, so drive it the way main does
    const direct = runGate(dir, "gate.mjs")
    assert.equal(direct.status, 0)
    assert.deepEqual(evaluate(["gate.mjs"], [direct], {}), [
      "gate.mjs: exited 0 from a directory holding nothing (last line: 0 finding(s)) - a gate that inspects nothing must fail, not report green",
    ])
    assert.equal(result.status, 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("a gate that fails, crashes or never finishes is accepted as loud", () => {
  const failing = fixture("process.exit(1)\n")
  const crashing = fixture('throw new Error("no such file")\n')
  try {
    const results = [runGate(failing.dir, "gate.mjs"), runGate(crashing.dir, "gate.mjs")]
    assert.deepEqual(evaluate(["gate.mjs", "other.mjs"], [...results, { rel: "other.mjs", status: null, timedOut: true, tail: "" }], {}), [])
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

test("the exemptions shipped in the guard each carry a reason", () => {
  for (const [rel, reason] of Object.entries(EXEMPT)) {
    assert.ok(typeof reason === "string" && reason.trim().length >= 40, `${rel} has no reason worth the name`)
  }
})
