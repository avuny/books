#!/usr/bin/env node
/**
 * Run every package's own lint script and report the result without failing the job (#1462).
 *
 * The repository has had a `lint` script in fourteen packages and a root `turbo lint` for as
 * long as anyone has looked, and no workflow invoked any of them. `deploy.yml` even carries a
 * comment asking for lint to be added "once they are defined as tasks in turbo.json", which
 * they already were. So lint was a check the repo described and never ran.
 *
 * It could not simply be wired in as a gate: `@avuny/books-web` alone reports 122 rule hits
 * across 85 files on `dev`, and a red step inside a required job blocks every merge, so the
 * first version would have turned every open head red for problems that predate the job. This
 * reports instead: it runs each package's lint, prints what it found, annotates the run with a
 * warning per package that has problems, and exits 0. When the count reaches zero the same
 * script can fail the step, and that is the change that makes lint a gate.
 *
 * Two deliberate choices:
 *
 * - It runs the package's own `lint` script through `pnpm --filter <name> run lint` rather than
 *   through turbo. The turbo `lint` tasks depend on `^build`, and the two web apps also depend
 *   on `api:generate`, so `turbo lint` would build the whole dependency graph and generate an
 *   API client first. None of the eslint configs in this repo use type-aware rules, so eslint
 *   needs neither, and skipping the build is the difference between a lint step that fits in
 *   the unit job and one that costs more than the job it sits in.
 * - It counts files from eslint's stylish output rather than asking for `-f json`, because the
 *   script it runs is the package's own (`eslint`, `eslint .`) and injecting a formatter would
 *   mean not running the script the repo defines.
 *
 * Usage: node ./scripts/lint-report.mjs [--json]
 * Writes a markdown summary to $GITHUB_STEP_SUMMARY when that is set, and a warning annotation
 * per package with problems. Never exits non-zero for lint findings.
 */
import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync, appendFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const GROUPS = ["apps", "packages"]

/** Every workspace package that declares a lint script, in a stable order. */
export function lintablePackages(root = ROOT) {
  const found = []
  for (const group of GROUPS) {
    const dir = join(root, group)
    if (!existsSync(dir)) continue
    for (const name of readdirSync(dir).sort()) {
      const manifest = join(dir, name, "package.json")
      if (!existsSync(manifest)) continue
      let parsed
      try {
        parsed = JSON.parse(readFileSync(manifest, "utf8"))
      } catch {
        continue
      }
      if (parsed.scripts && typeof parsed.scripts.lint === "string") {
        found.push({ name: parsed.name ?? `${group}/${name}`, script: parsed.scripts.lint })
      }
    }
  }
  return found
}

/**
 * Read one package's eslint output. Stylish prints each file path at column 0 followed by its
 * indented rule lines, then a `✖ N problems (E errors, W warnings)` summary and a rule table
 * whose counts sit in the first column. Anything else at column 0 is a path.
 */
export function summarize(rawOutput) {
  // eslint colours its output even when a step is not a terminal, and the escape codes sit between
  // the summary glyph and the counts. Strip them before matching, or a coloured run reads as a
  // package that "did not run".
  const output = rawOutput.replace(/\u001b\[[0-9;]*m/g, "")
  const lines = output.split("\n")
  const files = new Set()
  const rules = new Map()
  let problems = null
  let errors = 0
  let warnings = 0
  let fatal = null

  for (const line of lines) {
    const summary = line.match(/[✖✗]\s+(\d+)\s+problems?\s+\((\d+)\s+errors?,\s+(\d+)\s+warnings?\)/)
    if (summary) {
      problems = Number(summary[1])
      errors = Number(summary[2])
      warnings = Number(summary[3])
      continue
    }
    // A parse error or a missing config exits before the summary; keep the first line so the
    // report distinguishes "lint found problems" from "lint did not run".
    if (!fatal && /^\s*(error|Error)\b.*(Parsing|configuration|Cannot find|Failed to load)/.test(line)) {
      fatal = line.trim()
      continue
    }
    const rule = line.match(/^\s+(\d+)\s{2,}(\S+)\s*$/)
    if (rule) {
      const count = Number(rule[1])
      rules.set(rule[2], (rules.get(rule[2]) ?? 0) + count)
      continue
    }
    // Only a path counts as a file: stylish prints it at column 0, and it ends in a source
    // extension. Matching any unindented line over-counts, because multi-line messages and the
    // "Oops! Something went wrong" preamble are unindented too.
    if (/^\S/.test(line) && /\.(?:[cm]?[jt]sx?|vue|svelte)$/.test(line.trim())) files.add(line.trim())
  }

  const top = [...rules.entries()].sort((a, b) => b[1] - a[1])
  return { problems, errors, warnings, files: files.size, rules: top, fatal }
}

function runLint(pkg) {
  try {
    const stdout = execFileSync("pnpm", ["--filter", pkg.name, "run", "lint"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, FORCE_COLOR: "0", CI: "1" },
      maxBuffer: 64 * 1024 * 1024,
    })
    return { ok: true, output: stdout }
  } catch (error) {
    const out = `${error.stdout ?? ""}${error.stderr ?? ""}`
    return { ok: false, output: out }
  }
}

function main() {
  const asJson = process.argv.includes("--json")
  const packages = lintablePackages()
  if (packages.length === 0) {
    console.log("lint-report: no package declares a lint script")
    return
  }

  const results = []
  for (const pkg of packages) {
    const { ok, output } = runLint(pkg)
    const summary = summarize(output)
    results.push({ ...pkg, ok, ...summary })
    if (!ok) {
      const label = summary.fatal ? `lint did not run: ${summary.fatal}` : `${summary.problems ?? "unknown"} problems`
      console.log(`::warning title=${pkg.name} lint::${label}`)
      // A package that failed without a summary line is the case worth seeing raw: the parser
      // learning a new output shape is the difference between a count and a guess.
      if (summary.problems === null) {
        console.log(`--- ${pkg.name}: no summary line parsed, last lines of its output follow`)
        console.log(output.trimEnd().split("\n").slice(-20).join("\n"))
      }
    }
  }

  // Four states, because they mean different things to whoever reads this. `clean` and `warnings`
  // exit 0. `errors` exits non-zero with a count, which is a code problem. `broken` exits non-zero
  // with no count at all, which is a repository problem: the script is dead, and no amount of
  // cleanup in that package would change it. Lumping the last two together would have hidden
  // three dead lint scripts behind a "5 with findings" line on the first real run.
  for (const r of results) {
    r.state = r.ok ? (r.problems ? "warnings" : "clean") : (r.problems === null ? "broken" : "errors")
  }
  const totalProblems = results.reduce((sum, r) => sum + (r.problems ?? 0), 0)
  const totalFiles = results.reduce((sum, r) => sum + r.files, 0)
  const errorProblems = results.filter((r) => r.state === "errors").reduce((sum, r) => sum + (r.problems ?? 0), 0)
  const clean = results.filter((r) => r.state === "clean")
  const warningOnly = results.filter((r) => r.state === "warnings")
  const broken = results.filter((r) => r.state === "errors" || r.state === "broken")
  const dead = results.filter((r) => r.state === "broken")

  if (asJson) {
    console.log(JSON.stringify({ totalProblems, totalFiles, packages: results }, null, 2))
  } else {
    console.log(
      `lint-report: ${results.length} packages with a lint script — ${clean.length} clean, ${warningOnly.length} with warnings only, ` +
        `${results.filter((r) => r.state === "errors").length} with errors, ${dead.length} that could not run`
    )
    console.log(`lint-report: ${totalProblems} problems across ${totalFiles} files (${errorProblems} of them errors)`)
    for (const r of broken) {
      const rules = r.rules.slice(0, 6).map(([name, count]) => `${count} ${name}`).join(", ")
      const label = r.state === "broken" ? "COULD NOT RUN" : `${r.problems} in ${r.files} files`
      console.log(`  ${r.name.padEnd(28)} ${label}${rules ? ` — ${rules}` : ""}`)
    }
    if (dead.length > 0) {
      console.log(`lint-report: ${dead.length} package(s) declare a lint script that cannot run — see the tails above`)
    }
    // A total with no owner is not actionable. The packages that exit 0 with warnings are exactly
    // the ones nobody can name from a summary line, so the worst few are listed by name.
    const loudest = results
      .filter((r) => r.state === "warnings")
      .sort((a, b) => (b.problems ?? 0) - (a.problems ?? 0))
      .slice(0, 5)
    for (const r of loudest) {
      const rules = r.rules.slice(0, 3).map(([name, count]) => `${count} ${name}`).join(", ")
      console.log(`  ${r.name.padEnd(28)} ${String(r.problems).padStart(4)} warnings in ${r.files} files${rules ? ` — ${rules}` : ""}`)
    }
  }

  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = results
      .slice()
      .sort((a, b) => (b.problems ?? 0) - (a.problems ?? 0))
      .map((r) => `| \`${r.name}\` | ${r.state === "clean" ? "clean" : r.state === "warnings" ? `${r.problems} (warnings)` : r.state === "errors" ? `${r.problems} (errors)` : "**could not run**"} | ${r.files} | ${r.rules.slice(0, 3).map(([n, c]) => `${c} \`${n}\``).join("<br>") || "—"} |`)
    const markdown = [
      "## Lint (report-only, #1462)",
      "",
      `**${totalProblems} problems across ${totalFiles} files** (${errorProblems} of them errors), in ${broken.length} of ${results.length} packages that declare a lint script.` +
        (dead.length > 0 ? ` **${dead.length} of those packages cannot run their lint script at all** — they are marked "could not run" below, and their output is in the log.` : ""),
      "",
      "This step does not fail the job. Lint becomes a gate when the count reaches zero; until then a red step in a required job would block every open head for problems that predate it.",
      "",
      "| package | problems | files | worst rules |",
      "| --- | --- | --- | --- |",
      ...rows,
      "",
    ].join("\n")
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown)
  }

  // Report-only by design: findings are not this step's failure. A package whose lint could not
  // run at all still exits 0 here, because the warning annotation above already names it and the
  // first version of this check is not allowed to gate anything.
}

// Only run when executed, so the parser can be imported and exercised on its own.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
