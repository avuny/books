#!/usr/bin/env node
// Fails when a build writes a generated file that is neither declared in the task's turbo outputs nor
// committed, because a turbo cache hit will restore everything except that file (#1894).
//
// Why this exists: turbo restores ONLY a task's declared `outputs` on a cache hit. `@avuny/books-server#build`
// runs `intl:generate && routes:generate && openapi:generate && tsc`, and `openapi:generate` writes
// `src/api/openapi-document.generated.ts` — inside the source tree, covered by neither `dist/**` nor
// `openapi/**`. While that file is committed the gap is invisible: a cache hit leaves the committed copy in
// place. #1894 deletes the committed copy, and then a `FULL TURBO` replay restores everything except the one
// file the server imports, so the e2e web server dies with ERR_MODULE_NOT_FOUND before a single test runs
// (job 156313283947) while the replayed log still prints the generator's own "OpenAPI document served from
// ..." line.
//
// The rule: every path a package's build script writes through its generators must be either covered by that
// package's declared build outputs, or committed. A write that is neither is a cache-hit landmine.
//
// What it does NOT catch — stated because a guard that hides its blind spots is worse than none:
//   - writes performed by the compile step (`tsc`, `vite build`, `wrangler`); only the generator segments of
//     the build script are executed and observed;
//   - a generator that writes nothing because its input is unchanged: no write, no finding;
//   - declaration coverage is judged against the build task's OWN outputs. A file declared by a separate
//     turbo task (for example `api:generate` declaring `src/api/**`) is not counted as covered, because a
//     build that calls the generator directly through pnpm never runs that task;
//   - it does not check that turbo's inputs are complete, so a task that should have re-run but did not is
//     out of scope.
import { readFileSync, readdirSync, statSync, existsSync, unlinkSync } from "node:fs"
import { execFileSync, spawnSync } from "node:child_process"
import { join, relative, resolve, sep } from "node:path"

export const DEFAULT_TURBO = "turbo.json"
export const DEFAULT_ALLOWLIST = "scripts/build-outputs.allowlist.json"
const SKIP_DIRS = new Set(["node_modules", ".turbo", "dist", "coverage", ".wrangler", ".next", "build"])
const COMPILE_SEGMENT = /\b(tsc|vite|wrangler|next)\b/

/** Every path segment of a build script that runs a generator. Compile steps are dropped on purpose. */
export function generatorSegments(buildScript = "") {
  return buildScript
    .split("&&")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0)
    .filter((segment) => /generate/i.test(segment))
    .filter((segment) => !COMPILE_SEGMENT.test(segment))
}

/** The `outputs` a package's build task declares: `<pkg>#build` wins over the generic `build`. */
export function declaredOutputs(turbo, packageName) {
  const tasks = turbo?.tasks ?? {}
  const task = tasks[`${packageName}#build`] ?? tasks.build ?? {}
  return Array.isArray(task.outputs) ? task.outputs : []
}

/** turbo glob semantics, for the subset this repo uses: `dir/**`, `*.ext`, `dir/*.ext`, literal paths. */
export function globMatches(glob, path) {
  const normal = path.split(sep).join("/")
  const pattern = glob.split(sep).join("/")
  if (pattern.endsWith("/**")) {
    const base = pattern.slice(0, -3)
    return normal === base || normal.startsWith(`${base}/`)
  }
  if (!pattern.includes("*")) return normal === pattern
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, ".*").replace(/\*/g, "[^/]*")
  return new RegExp(`^${escaped}$`).test(normal)
}

export function isCovered(path, globs) {
  return globs.some((glob) => globMatches(glob, path))
}

/**
 * Sort the writes into what a cache hit can lose and what it cannot.
 *
 * A write is safe when the build task declares it, or when the file is committed: a cache hit restores the
 * declared outputs and leaves the checkout's committed files alone. A write that is neither is the #1894
 * failure, unless the allowlist names it with a reason.
 */
export function classifyWrites(writes, outputs, isTracked, allowlist = { allow: [] }, packageName = "") {
  const safe = []
  const excused = []
  const findings = []
  for (const write of writes) {
    if (isCovered(write.path, outputs)) {
      safe.push({ ...write, why: "declared in the build task outputs" })
      continue
    }
    if (isTracked(write.path)) {
      safe.push({ ...write, why: "committed, so a cache hit cannot lose it" })
      continue
    }
    const entry = (allowlist.allow ?? []).find(
      (candidate) => (candidate.package === undefined || candidate.package === packageName) && globMatches(candidate.path, write.path),
    )
    if (entry) {
      if (entry.whileTracked && !isTracked(write.path)) {
        findings.push({ ...write, why: `allowlisted only while committed (${entry.reason}), and it is not committed` })
        continue
      }
      excused.push({ ...write, why: entry.reason })
      continue
    }
    findings.push({ ...write, why: "neither declared in the build task outputs nor committed" })
  }
  return { safe, excused, findings }
}

function walk(dir, root, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue
      walk(join(dir, entry.name), root, out)
      continue
    }
    if (!entry.isFile()) continue
    const full = join(dir, entry.name)
    const stat = statSync(full)
    out.set(relative(root, full).split(sep).join("/"), `${stat.mtimeMs}:${stat.size}`)
  }
  return out
}

/** mtime+size snapshot: a generator that rewrites identical bytes still touches the file. */
export function snapshot(packageDir, excludeGlobs = []) {
  const kept = new Map()
  for (const [path, stamp] of walk(packageDir, packageDir, new Map())) {
    if (isCovered(path, excludeGlobs)) continue
    kept.set(path, stamp)
  }
  return kept
}

export function diffSnapshots(before, after) {
  const writes = []
  for (const [path, stamp] of after) {
    const previous = before.get(path)
    if (previous === undefined) writes.push({ path, kind: "created" })
    else if (previous !== stamp) writes.push({ path, kind: "rewritten" })
  }
  return writes
}

export function packagesWithGenerators(root) {
  const found = []
  for (const group of ["apps", "packages"]) {
    const groupDir = join(root, group)
    if (!existsSync(groupDir)) continue
    for (const entry of readdirSync(groupDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const packageJson = join(groupDir, entry.name, "package.json")
      if (!existsSync(packageJson)) continue
      const parsed = JSON.parse(readFileSync(packageJson, "utf8"))
      const build = parsed.scripts?.build ?? ""
      if (generatorSegments(build).length === 0) continue
      found.push({ name: parsed.name, dir: join(groupDir, entry.name), build })
    }
  }
  return found
}

function isTracked(root, absolutePath) {
  const result = spawnSync("git", ["ls-files", "--error-unmatch", relative(root, absolutePath)], {
    cwd: root,
    stdio: "ignore",
  })
  return result.status === 0
}

function restore(root, packageDir, writes) {
  for (const write of writes) {
    const full = join(packageDir, write.path)
    if (write.kind === "created") {
      if (existsSync(full)) unlinkSync(full)
      continue
    }
    const tracked = spawnSync("git", ["ls-files", "--error-unmatch", relative(root, full)], { cwd: root, stdio: "ignore" })
    if (tracked.status === 0) execFileSync("git", ["checkout", "--", relative(root, full)], { cwd: root, stdio: "ignore" })
    else if (existsSync(full)) unlinkSync(full)
  }
}

function runSegment(packageDir, segment) {
  const result = spawnSync("sh", ["-c", segment], { cwd: packageDir, stdio: "inherit" })
  if (result.status !== 0) {
    throw new Error(`generator failed in ${packageDir}: ${segment} (exit ${result.status})`)
  }
}

/** Group findings so a directory of generated clients prints as one line, not four hundred. */
export function summarizeFindings(findings, threshold = 4) {
  const byDir = new Map()
  for (const finding of findings) {
    const dir = finding.path.includes("/") ? finding.path.slice(0, finding.path.lastIndexOf("/")) : "."
    if (!byDir.has(dir)) byDir.set(dir, [])
    byDir.get(dir).push(finding)
  }
  const lines = []
  for (const [dir, group] of [...byDir.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (group.length >= threshold) {
      lines.push(`${dir}/ (${group.length} files, ${group[0].kind}): ${group[0].why}`)
      continue
    }
    for (const finding of group) lines.push(`${finding.path} (${finding.kind}): ${finding.why}`)
  }
  return lines
}

export function checkPackage({ root, pkg, turbo, allowlist, dryRun = false }) {
  const outputs = declaredOutputs(turbo, pkg.name)
  const segments = generatorSegments(pkg.build)
  if (dryRun) return { package: pkg.name, segments, outputs, writes: [], safe: [], excused: [], findings: [] }

  const before = snapshot(pkg.dir, outputs)
  for (const segment of segments) runSegment(pkg.dir, segment)
  const after = snapshot(pkg.dir, outputs)
  const writes = diffSnapshots(before, after)
  restore(root, pkg.dir, writes)

  const { safe, excused, findings } = classifyWrites(
    writes,
    outputs,
    (path) => isTracked(root, join(pkg.dir, path)),
    allowlist,
    pkg.name,
  )
  return { package: pkg.name, segments, outputs, writes, safe, excused, findings }
}

function main() {
  const root = resolve(process.cwd())
  const args = process.argv.slice(2)
  const only = args.flatMap((arg, index) => (arg === "--package" ? [args[index + 1]] : []))
  const dryRun = args.includes("--dry-run")
  const turbo = JSON.parse(readFileSync(join(root, DEFAULT_TURBO), "utf8"))
  const allowlist = existsSync(join(root, DEFAULT_ALLOWLIST))
    ? JSON.parse(readFileSync(join(root, DEFAULT_ALLOWLIST), "utf8"))
    : { allow: [] }

  const packages = packagesWithGenerators(root).filter((pkg) => only.length === 0 || only.includes(pkg.name))
  if (packages.length === 0) {
    console.error("check-build-outputs: no package with a generator in its build script matched")
    process.exit(2)
  }

  let failed = false
  for (const pkg of packages) {
    const result = checkPackage({ root, pkg, turbo, allowlist, dryRun })
    const label = `${result.package} [${result.segments.join(" && ")}]`
    const excusedReasons = [...new Set(result.excused.map((write) => write.why))]
    const excused = result.excused.length === 0 ? "" : `excused ${result.excused.length} write(s) - ${excusedReasons.join("; ")}`
    if (result.findings.length === 0) {
      console.log(
        `ok   ${label}: ${result.writes.length} write(s), none that a cache hit could lose${excused ? `; excused: ${excused}` : ""}`,
      )
      continue
    }
    failed = true
    console.error(`FAIL ${label}`)
    for (const line of summarizeFindings(result.findings)) console.error(`     ${line}`)
    console.error(`     declared build outputs: ${result.outputs.join(", ") || "(none)"}`)
    console.error(`     cure: declare the path in ${result.package}#build outputs, or keep it committed`)
  }
  process.exit(failed ? 1 : 0)
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(sep).join("/"))) main()
