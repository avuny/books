// Unit tests for scripts/check-build-outputs.mjs (#1894).
//
// The guard itself is exercised end to end against a real tree by hand; these tests pin the parts that are
// easy to get subtly wrong — which segments count as generators, what "covered" means for a turbo glob, and
// the one rule that makes the guard catch #1894: a write is safe only if the build task declares it or the
// file is committed.
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  classifyWrites,
  declaredOutputs,
  diffSnapshots,
  generatorSegments,
  globMatches,
  summarizeFindings,
} from "./check-build-outputs.mjs"

test("generatorSegments keeps the generators and drops the compile steps", () => {
  assert.deepEqual(
    generatorSegments("pnpm intl:generate && pnpm routes:generate && pnpm openapi:generate && tsc -p tsconfig.build.json"),
    ["pnpm intl:generate", "pnpm routes:generate", "pnpm openapi:generate"],
  )
  assert.deepEqual(generatorSegments("tsx ./scripts/generate-barrel.ts && tsc -p tsconfig.build.json"), [
    "tsx ./scripts/generate-barrel.ts",
  ])
  assert.deepEqual(generatorSegments("pnpm --filter @avuny/platform-server openapi:generate && pnpm api:generate && tsc -b && vite build"), [
    "pnpm --filter @avuny/platform-server openapi:generate",
    "pnpm api:generate",
  ])
  assert.deepEqual(generatorSegments("tsc -p tsconfig.build.json && vite build"), [])
})

test("declaredOutputs prefers the package-specific build task", () => {
  const turbo = {
    tasks: {
      build: { outputs: ["dist/**"] },
      "@avuny/books-server#build": { outputs: ["dist/**", "openapi/**"] },
    },
  }
  assert.deepEqual(declaredOutputs(turbo, "@avuny/books-server"), ["dist/**", "openapi/**"])
  assert.deepEqual(declaredOutputs(turbo, "@avuny/books-web"), ["dist/**"])
  assert.deepEqual(declaredOutputs({}, "@avuny/books-web"), [])
})

test("globMatches follows turbo output globs", () => {
  assert.equal(globMatches("dist/**", "dist/index.js"), true)
  assert.equal(globMatches("dist/**", "dist/a/b/c.js"), true)
  assert.equal(globMatches("dist/**", "dist"), true)
  assert.equal(globMatches("dist/**", "src/index.ts"), false)
  assert.equal(globMatches("src/api/openapi-document.generated.*", "src/api/openapi-document.generated.ts"), true)
  assert.equal(globMatches("src/api/openapi-document.generated.*", "src/api/other.generated.ts"), false)
  assert.equal(globMatches("src/api/**", "src/api/model/x.ts"), true)
  assert.equal(globMatches("openapi/**", "openapi/openapi.json"), true)
})

test("a write the build task does not declare is safe only while it is committed", () => {
  const outputs = ["dist/**", "openapi/**"]
  const writes = [{ path: "src/api/openapi-document.generated.ts", kind: "created" }]

  const committed = classifyWrites(writes, outputs, () => true)
  assert.equal(committed.findings.length, 0)
  assert.equal(committed.safe[0].why, "committed, so a cache hit cannot lose it")

  const uncommitted = classifyWrites(writes, outputs, () => false)
  assert.equal(uncommitted.findings.length, 1)
  assert.equal(uncommitted.findings[0].path, "src/api/openapi-document.generated.ts")
})

test("a declared output is safe whether or not it is committed", () => {
  const { findings, safe } = classifyWrites(
    [{ path: "dist/index.js", kind: "created" }],
    ["dist/**"],
    () => false,
  )
  assert.equal(findings.length, 0)
  assert.equal(safe[0].why, "declared in the build task outputs")
})

test("an allowlist entry excuses a write, unless it says it only holds while committed", () => {
  const writes = [{ path: "src/api/**/x.ts", kind: "created" }]
  const writes2 = [{ path: "src/api/model/x.ts", kind: "created" }]
  const allowlist = { allow: [{ package: "@avuny/platform-web", path: "src/api/**", reason: "declared by api:generate" }] }
  const excused = classifyWrites(writes2, [], () => false, allowlist, "@avuny/platform-web")
  assert.equal(excused.findings.length, 0)
  assert.equal(excused.excused.length, 1)

  const otherPackage = classifyWrites(writes2, [], () => false, allowlist, "@avuny/books-server")
  assert.equal(otherPackage.findings.length, 1)

  const conditional = {
    allow: [{ package: "@avuny/books-server", path: "src/api/openapi-document.generated.ts", reason: "committed", whileTracked: true }],
  }
  const stillCommitted = classifyWrites(writes, [], () => true, conditional, "@avuny/books-server")
  assert.equal(stillCommitted.findings.length, 0)
  const uncommitted = classifyWrites(
    [{ path: "src/api/openapi-document.generated.ts", kind: "created" }],
    [],
    () => false,
    conditional,
    "@avuny/books-server",
  )
  assert.equal(uncommitted.findings.length, 1)
  assert.match(uncommitted.findings[0].why, /no longer tracked|not committed/)
})

test("diffSnapshots reports creations and rewrites, not untouched files", () => {
  const before = new Map([
    ["src/a.ts", "1:10"],
    ["src/b.ts", "2:20"],
  ])
  const after = new Map([
    ["src/a.ts", "1:10"],
    ["src/b.ts", "3:20"],
    ["src/c.ts", "4:40"],
  ])
  assert.deepEqual(diffSnapshots(before, after), [
    { path: "src/b.ts", kind: "rewritten" },
    { path: "src/c.ts", kind: "created" },
  ])
})

test("summarizeFindings collapses a generated directory into one line", () => {
  const findings = Array.from({ length: 6 }, (_, index) => ({
    path: `src/api/model/m${index}.ts`,
    kind: "created",
    why: "neither declared in the build task outputs nor committed",
  }))
  const lines = summarizeFindings(findings)
  assert.equal(lines.length, 1)
  assert.match(lines[0], /^src\/api\/model\/ \(6 files, created\)/)
})
