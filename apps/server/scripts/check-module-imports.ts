/**
 * Import every module a change touches, for real (#2107).
 *
 * A typecheck catches a missing import; this catches it in seconds, in the same resolution the
 * server uses at boot. The case that prompted it: a sweep edited 34 route modules and dropped
 * `import { requireAuth as defaultRequireAuth }` from fourteen of them, because the tool that
 * pruned imports matched the specifier text instead of the local name. Nothing failed until CI ran
 * `openapi:generate`, which imports every route and died with
 * `ReferenceError: defaultRequireAuth is not defined`.
 *
 * A `ReferenceError` at import time is exactly what this reports, and it reports it before a
 * typecheck, a build or a test run has been paid for.
 *
 * Usage
 *   pnpm check:imports                    # modules changed against origin/dev, plus the working tree
 *   pnpm check:imports -- src/a.ts src/b.ts
 *   pnpm check:imports --strict           # a module that cannot be resolved counts as a failure
 *   pnpm check:imports --base origin/main # compare against another ref
 *
 * Exit codes: 0 when every module imports, 1 when one throws.
 *
 * A module that fails with a bare-package resolve error is reported as SKIP rather than FAIL,
 * because in a sandbox a workspace package may simply not be built (`@avuny/contracts/dist/...`
 * is the usual one). A relative import that does not resolve is a real failure and is never
 * skipped: that is a typo in a path, not an environment.
 */
import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"
import process from "node:process"

const SERVER_ROOT = path.resolve(import.meta.dirname, "..")
const STRICT = process.argv.includes("--strict")
const baseArg = process.argv.indexOf("--base")
const BASE = baseArg === -1 ? "origin/dev" : (process.argv[baseArg + 1] ?? "origin/dev")
const argv = process.argv
  .slice(2)
  .filter((a, i, all) => !a.startsWith("--") && all[i - 1] !== "--base")

/** Modules changed against the base branch, plus anything uncommitted. */
function changedModules(): string[] {
  const out = spawnSync("git", ["diff", "--name-only", "--diff-filter=ACMR", BASE], {
    cwd: SERVER_ROOT,
    encoding: "utf8",
  })
  const uncommitted = spawnSync(
    "git",
    ["diff", "--name-only", "--diff-filter=ACMR", "HEAD"],
    { cwd: SERVER_ROOT, encoding: "utf8" }
  )
  const untracked = spawnSync(
    "git",
    ["ls-files", "--others", "--exclude-standard"],
    { cwd: SERVER_ROOT, encoding: "utf8" }
  )
  const all = [out.stdout, uncommitted.stdout, untracked.stdout]
    .filter(Boolean)
    .join("\n")
    .split("\n")
  return [
    ...new Set(
      all
        .map((f) => f.trim())
        .filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts"))
        .map((f) => path.resolve(SERVER_ROOT, "..", "..", f))
        .filter((f) => f.startsWith(SERVER_ROOT) && existsSync(f))
    ),
  ]
}

type Result = { file: string; verdict: "ok" | "skip" | "fail"; detail?: string }

function checkOne(file: string): Result {
  const rel = "./" + path.relative(SERVER_ROOT, file).split(path.sep).join("/")
  const child = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "-e",
      `import(${JSON.stringify(rel)}).then(() => process.exit(0), (e) => { console.error(String((e && e.stack) || e)); process.exit(1) })`,
    ],
    { cwd: SERVER_ROOT, encoding: "utf8", timeout: 120_000 }
  )
  if (child.status === 0) return { file: rel, verdict: "ok" }

  const output = `${child.stdout ?? ""}\n${child.stderr ?? ""}`
  const firstError =
    output
      .split("\n")
      .map((l) => l.trim())
      .find((l) => /Error|error:/.test(l)) ?? output.split("\n")[0]?.trim() ?? "unknown"

  // A broken path is never an environment problem; an unbuilt workspace package always is. The
  // resolver reports both as "Cannot find module", so they are told apart by shape: a relative
  // specifier, or an absolute path inside this package's own source, is a typo or a missing file.
  // An absolute path into `node_modules` is a dependency that was not built.
  const unresolved = /Cannot find module '([^']+)'/.exec(output)
  if (unresolved) {
    const target = unresolved[1]
    const brokenPath =
      target.startsWith("./") ||
      target.startsWith("../") ||
      (target.startsWith("/") && !target.includes("/node_modules/"))
    if (!brokenPath) {
      return {
        file: rel,
        verdict: STRICT ? "fail" : "skip",
        detail: `cannot resolve ${target} (is that workspace package built?)`,
      }
    }
  }
  return { file: rel, verdict: "fail", detail: firstError }
}

const files = argv.length > 0 ? argv.map((f) => path.resolve(process.cwd(), f)) : changedModules()
if (files.length === 0) {
  console.log("check:imports: no changed modules to check")
  process.exit(0)
}

const results = files.map(checkOne)
for (const r of results) {
  const label = r.verdict === "ok" ? "ok  " : r.verdict === "skip" ? "skip" : "FAIL"
  console.log(`${label} ${r.file}${r.detail ? ` - ${r.detail}` : ""}`)
}

const failed = results.filter((r) => r.verdict === "fail")
const skipped = results.filter((r) => r.verdict === "skip")
console.log(
  `\ncheck:imports: ${results.length - failed.length - skipped.length} imported, ${skipped.length} skipped, ${failed.length} failed`
)
process.exit(failed.length > 0 ? 1 : 0)
