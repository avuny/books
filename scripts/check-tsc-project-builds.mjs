#!/usr/bin/env node
// A package whose tsconfig is a project-reference shell cannot be checked with `tsc -p` or
// `tsc --noEmit`.
//
// `apps/platform-web/tsconfig.json` and `apps/web/tsconfig.json` are `{ "files": [], "references":
// [...] }`: the root config owns no source file, so `tsc --noEmit` in those directories reads the
// empty file list, checks nothing and exits 0. Only `tsc -b` follows the references and checks the
// real source. Both packages' `typecheck` and `build` scripts already pass `-b`, so the tree is
// correct today; the hazard is the next person, or agent, who types the bare command and reads a
// green exit as proof. That is how a type error reached CI on #2098 after a local "clean".
//
// This guard keeps the invariant mechanical: in any package whose tsconfig has an empty `files`
// array and a non-empty `references`, every script that invokes `tsc` must pass `-b`/`--build`.
//
// Usage: node scripts/check-tsc-project-builds.mjs [--root <dir>]
import fs from "node:fs"
import path from "node:path"

const SKIP_DIRS = new Set(["node_modules", "dist", "build", ".git", ".turbo", "coverage", "playwright-report", "test-results"])

/** tsconfig files are JSONC: comments and trailing commas are legal and appear in this repo. */
export function readJsonc(file) {
  const raw = fs.readFileSync(file, "utf8")
  const withoutComments = raw
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'\\])\/\/.*$/gm, "$1")
  const withoutTrailingCommas = withoutComments.replace(/,\s*([}\]])/g, "$1")
  return JSON.parse(withoutTrailingCommas)
}

/** Every package.json under `root`, as `{ dir, manifest }`, skipping build output and dependencies. */
export function findPackages(root) {
  const found = []
  const walk = (dir) => {
    let entries
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || SKIP_DIRS.has(entry.name)) continue
      const child = path.join(dir, entry.name)
      const manifestPath = path.join(child, "package.json")
      if (fs.existsSync(manifestPath)) {
        try {
          found.push({ dir: child, manifest: JSON.parse(fs.readFileSync(manifestPath, "utf8")) })
        } catch {
          // A malformed manifest is somebody else's failure; this guard only reads scripts.
        }
      }
      walk(child)
    }
  }
  walk(root)
  return found.sort((a, b) => a.dir.localeCompare(b.dir))
}

/** The `tsc` invocations in one script command, ignoring the word inside other flags. */
export function tscInvocations(command) {
  return command
    .split(/&&|\|\||;/)
    .map((part) => part.trim())
    .filter((part) => /(^|\s)tsc(\s|$)/.test(part))
}

/** True when a tsc invocation asks for a build, which is what follows project references. */
export function isProjectBuild(invocation) {
  return /(^|\s)(-b|--build)(\s|$)/.test(invocation)
}

/**
 * Scripts in one package that run `tsc` without `-b`, when the package's tsconfig is a shell.
 * Returns `{ checked, violations, why }`: `checked` is false when the package has no root tsconfig
 * or its tsconfig owns real files, which is most of the repo.
 */
export function inspectPackage({ dir, manifest }) {
  const tsconfigPath = path.join(dir, "tsconfig.json")
  if (!fs.existsSync(tsconfigPath)) return { checked: false, violations: [] }

  let tsconfig
  try {
    tsconfig = readJsonc(tsconfigPath)
  } catch {
    return { checked: false, violations: [] }
  }

  const filesEmpty = Array.isArray(tsconfig.files) && tsconfig.files.length === 0
  const includeEmpty = Array.isArray(tsconfig.include) && tsconfig.include.length === 0
  const references = Array.isArray(tsconfig.references) ? tsconfig.references : []
  const isShell = (filesEmpty || includeEmpty) && references.length > 0
  if (!isShell) return { checked: false, violations: [] }

  const violations = []
  for (const [name, command] of Object.entries(manifest.scripts ?? {})) {
    if (typeof command !== "string") continue
    for (const invocation of tscInvocations(command)) {
      if (isProjectBuild(invocation)) continue
      violations.push({ script: name, invocation, tsconfigPath })
    }
  }
  return { checked: true, violations }
}

function main() {
  const rootFlag = process.argv.indexOf("--root")
  const root = rootFlag > -1 ? path.resolve(process.argv[rootFlag + 1]) : process.cwd()

  const packages = findPackages(root)
  const inspected = []
  const violations = []
  for (const pkg of packages) {
    const result = inspectPackage(pkg)
    if (!result.checked) continue
    inspected.push(path.relative(root, pkg.dir) || ".")
    for (const violation of result.violations) violations.push({ packageDir: path.relative(root, pkg.dir) || ".", ...violation })
  }

  // The same rule this guard exists to enforce, applied to itself: a run that inspected nothing is
  // not a pass. A renamed tsconfig key or a changed directory layout must fail here, not pass quiet.
  const nothingInspected = inspected.length === 0

  for (const violation of violations) {
    console.error(`FAIL ${violation.packageDir}: script "${violation.script}" runs \`${violation.invocation}\``)
    console.error(`     ${path.relative(root, violation.tsconfigPath)} has an empty file list and project references, so that command checks no source file`)
    console.error(`     cure: pass -b (for example \`tsc -b --noEmit\`), which follows the references`)
  }
  if (nothingInspected) {
    console.error("FAIL nothing was inspected: no package with an empty-file-list, project-reference tsconfig was found")
    console.error("     cure: run this from the repository root, and check that the tsconfig layout still has that shape")
  }

  console.log(
    `${inspected.length} project-reference package(s) checked${inspected.length ? `: ${inspected.join(", ")}` : ""}, ${violations.length} violation(s)`,
  )
  process.exit(violations.length > 0 || nothingInspected ? 1 : 0)
}

if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) main()
