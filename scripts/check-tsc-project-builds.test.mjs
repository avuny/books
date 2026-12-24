// Unit tests for scripts/check-tsc-project-builds.mjs.
//
// The guard exists because `tsc --noEmit` in a package whose tsconfig is `{ "files": [],
// "references": [...] }` checks no source file and exits 0 — a green exit for a command that read
// nothing. These tests pin both directions: the command it must reject, the command it must accept,
// and the run that inspects nothing, which must fail rather than pass quietly.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

import { inspectPackage, isProjectBuild, readJsonc, tscInvocations } from "./check-tsc-project-builds.mjs"

const SCRIPT = fileURLToPath(new URL("./check-tsc-project-builds.mjs", import.meta.url))

const makePackage = (tsconfig, scripts) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tsc-project-builds-"))
  fs.writeFileSync(path.join(dir, "tsconfig.json"), tsconfig)
  return { dir, manifest: { name: "fixture", scripts } }
}

const SHELL_TSCONFIG = `{
  // the root config owns no file; only the references below are real
  "files": [],
  "references": [{ "path": "./tsconfig.app.json" }],
}
`

test("readJsonc accepts the comments and trailing comma a tsconfig is allowed to carry", () => {
  const { dir } = makePackage(SHELL_TSCONFIG, {})
  const parsed = readJsonc(path.join(dir, "tsconfig.json"))
  assert.deepEqual(parsed.files, [])
  assert.equal(parsed.references.length, 1)
})

test("tscInvocations finds the compiler in a compound script and ignores other words", () => {
  assert.deepEqual(tscInvocations("pnpm api:generate && tsc -b --noEmit"), ["tsc -b --noEmit"])
  assert.deepEqual(tscInvocations("vite build"), [])
  assert.deepEqual(tscInvocations("pnpm tsc:watch"), [])
})

test("isProjectBuild recognises both spellings and rejects a plain run", () => {
  assert.equal(isProjectBuild("tsc -b --noEmit"), true)
  assert.equal(isProjectBuild("tsc --build"), true)
  assert.equal(isProjectBuild("tsc --noEmit"), false)
  assert.equal(isProjectBuild("tsc -p tsconfig.build.json"), false)
})

test("a shell tsconfig with a plain tsc script is a violation", () => {
  const pkg = makePackage(SHELL_TSCONFIG, { typecheck: "tsc --noEmit", build: "tsc -b && vite build" })
  const result = inspectPackage(pkg)
  assert.equal(result.checked, true)
  assert.equal(result.violations.length, 1)
  assert.equal(result.violations[0].script, "typecheck")
})

test("the same package with -b is clean", () => {
  const pkg = makePackage(SHELL_TSCONFIG, { typecheck: "tsc -b --noEmit", build: "tsc -b && vite build" })
  const result = inspectPackage(pkg)
  assert.equal(result.checked, true)
  assert.deepEqual(result.violations, [])
})

test("a tsconfig that owns real files is not a shell, so a plain tsc there is fine", () => {
  const pkg = makePackage(`{ "include": ["src"], "references": [{ "path": "../contracts" }] }`, { typecheck: "tsc --noEmit" })
  const result = inspectPackage(pkg)
  assert.equal(result.checked, false)
  assert.deepEqual(result.violations, [])
})

test("the CLI fails a tree it cannot inspect, and passes the real tree", () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "tsc-project-builds-empty-"))
  const emptyRun = spawnSync(process.execPath, [SCRIPT, "--root", empty], { encoding: "utf8" })
  assert.equal(emptyRun.status, 1, `expected exit 1, got ${emptyRun.status}: ${emptyRun.stdout}${emptyRun.stderr}`)
  assert.match(emptyRun.stderr, /nothing was inspected/)

  const repoRoot = fileURLToPath(new URL("..", import.meta.url))
  const repoRun = spawnSync(process.execPath, [SCRIPT, "--root", repoRoot], { encoding: "utf8" })
  assert.equal(repoRun.status, 0, `expected exit 0, got ${repoRun.status}: ${repoRun.stdout}${repoRun.stderr}`)
  assert.match(repoRun.stdout, /apps\/platform-web/)
  assert.match(repoRun.stdout, /0 violation\(s\)/)
})
