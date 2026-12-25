import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const SCRIPT = join(ROOT, "scripts", "check-test-assertions.mjs")

const run = (cwd) => spawnSync(process.execPath, [SCRIPT], { cwd, encoding: "utf8" })

test("a tree with no source in it fails instead of reporting a clean scan (#2119)", () => {
  const empty = mkdtempSync(join(tmpdir(), "no-source-"))
  try {
    const result = run(empty)
    assert.equal(result.status, 1, "an empty tree must not pass")
    assert.match(result.stderr, /nothing was inspected/)
    assert.doesNotMatch(result.stdout, /no `\.fails\(` in 0 source files/)
  } finally {
    rmSync(empty, { recursive: true, force: true })
  }
})

test("the real tree is scanned and passes", () => {
  const result = run(ROOT)
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /no `\.fails\(` in (\d+) source files/)
  const scanned = Number(result.stdout.match(/in (\d+) source files/)[1])
  assert.ok(scanned > 100, `expected a real scan, got ${scanned} files`)
})
