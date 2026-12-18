import { readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

/**
 * The test-support folder holds code that must never be reachable from a deployed build: fixtures
 * that create users, seed databases and write platform settings. It is guarded at runtime
 * (`loadTestEnv` refuses anything that is not a local test database), and this is the other half of
 * the guard, the half that does not depend on anyone remembering (#1736).
 *
 * If a production module ever imports from here, the import is the bug, not this test.
 */
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), "../..")

const walk = (dir: string, out: string[] = []): string[] => {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      walk(full, out)
      continue
    }
    if (entry.endsWith(".ts")) out.push(full)
  }
  return out
}

describe("test support stays out of the deployed build", () => {
  it("no non-test module imports test-support", () => {
    const offenders: string[] = []
    for (const file of walk(SRC)) {
      const rel = file.slice(SRC.length + 1)
      if (rel.startsWith("api/test-support/")) continue
      if (/\.(int\.)?test\.ts$/.test(rel)) continue
      const source = readFileSync(file, "utf8")
      // A file that imports vitest's test API is a test whatever it is called: it cannot be in a
      // deployed build, because the bundler would have to ship the test runner. Naming is a
      // separate defect (a suite the projects' globs do not collect), not a leak of fixtures.
      if (/from\s+["']vitest["']/.test(source)) continue
      if (/from\s+["'][^"']*test-support[^"']*["']/.test(source)) {
        offenders.push(rel)
      }
    }
    expect(offenders).toEqual([])
  })
})
