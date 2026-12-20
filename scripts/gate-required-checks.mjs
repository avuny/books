#!/usr/bin/env node
// The merge gate's required checks, read out of the workflows that produce them.
//
// Why this exists: the gate used to accept any single non-gate check run on the head plus
// a review record. A head whose e2e shards were cancelled, superseded or never started could
// therefore merge on a green lint job, and twice in one night a cancelled run overwrote a green
// one. The gate now requires the named checks to be present and successful on the head it is
// evaluating, and the names come from here rather than from a list typed into the gate, so a job
// renamed in `tests.yml` cannot silently drop out of what the gate requires.
//
// `--check` compares what the workflows produce against `gate-required-checks.expected.json` and
// fails on any difference. That is the test: adding, renaming or removing a job in either workflow
// fails CI until the expectation is updated deliberately, which is the point - the gate's idea of
// "the suite ran" is not allowed to drift away from the suite that actually runs.
//
// The docs tier is not derived here. `tests.yml` decides it in the `changes` job and publishes the
// answer on that job's own check run, and the gate reads it from there - one source of truth, so a
// widened docs rule in CI cannot leave the gate demanding a job that never ran.
//
// The parse is deliberately shallow. These two files are ours, the shape is stable, and a real
// YAML dependency cannot be installed in the gate job, which runs `actions/checkout` and nothing
// else. Anything this cannot read it throws on rather than guessing: a job whose name uses a
// matrix key with no inline list, for instance, fails loudly instead of producing a wrong name.
//
// Which copy of the workflows is read is `manifestSource` below (#1781). The gate runs this script
// from the base branch either way - the policy code never comes from the head - but for a release
// pull request the workflow files it reads may come from the candidate, because the candidate is
// what is about to become the base and a release that renames a check otherwise deadlocks against
// names it can never produce.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const WORKFLOWS = ['.github/workflows/tests.yml', '.github/workflows/deploy.yml']
const EXPECTED_PATH = 'scripts/gate-required-checks.expected.json'

// The job that decides the docs tier. Its output decides whether the expensive jobs run, so it is
// a dependency of them rather than evidence in its own right; it still runs on every pull request
// and requiring it costs nothing.
const TIER_JOB = 'changes'

function jobsOf(path) {
  const lines = readFileSync(path, 'utf8').split('\n')
  const start = lines.findIndex((line) => /^jobs:\s*$/.test(line))
  if (start === -1) throw new Error(`${path}: no top-level jobs: block`)

  const jobs = []
  let current = null
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i]
    if (/^\S/.test(line) && line.trim() !== '') break // the next top-level key ends jobs:
    const jobId = line.match(/^ {2}([A-Za-z0-9_-]+):\s*$/)
    if (jobId) {
      current = { id: jobId[1], path, body: [] }
      jobs.push(current)
      continue
    }
    if (current) current.body.push(line)
  }
  return jobs
}

/**
 * Reads a job-level scalar. Two YAML forms are handled beyond the plain one, because a value that is
 * read wrongly here becomes a required check name no head produces, and that fails closed on every
 * pull request (#1756, #1759):
 *
 * - a quoted value keeps its quotes in the file but not in what GitHub publishes, so they are stripped;
 * - a block scalar (`|`, `>`) is folded back into one string, which is what `if:` needs to be read as.
 */
function field(body, key) {
  const at = body.findIndex((l) => new RegExp(`^ {4}${key}:\\s*(\\S|$)`).test(l))
  if (at === -1) return null
  const raw = body[at].replace(new RegExp(`^ {4}${key}:\\s*`), '').trim()
  if (/^[|>][+-]?$/.test(raw)) {
    const rest = []
    for (let i = at + 1; i < body.length; i += 1) {
      const line = body[i]
      if (line.trim() !== '' && !/^ {6,}/.test(line)) break
      rest.push(line.trim())
    }
    const folded = rest.join(' ').trim()
    return folded === '' ? null : folded
  }
  if (raw === '') return null
  // Only a value that is quoted as a whole is unquoted. Stripping a trailing quote unconditionally
  // mangles a condition that merely ends with one (`github.ref == 'refs/heads/main'`).
  const quote = raw[0]
  if ((quote === '"' || quote === "'") && raw.length > 1 && raw.endsWith(quote)) {
    return raw.slice(1, -1)
  }
  return raw
}

/**
 * The job's dependencies in every form GitHub accepts: a scalar, an inline list, or a block list.
 * Reading only the scalar form silently made every database job an always-required check when it
 * waited on the tier and the mirror together (#1752), which refuses docs-only heads for a job that
 * legitimately did not run.
 */
function needsOf(body) {
  const at = body.findIndex((l) => /^ {4}needs:\s*(\S|$)/.test(l))
  if (at === -1) return []
  const raw = body[at].replace(/^ {4}needs:\s*/, '').trim()
  const clean = (v) => v.trim().replace(/^["']|["']$/g, '')
  if (raw.startsWith('[')) {
    return raw
      .replace(/^\[/, '')
      .replace(/\]$/, '')
      .split(',')
      .map(clean)
      .filter(Boolean)
  }
  if (raw !== '') return [clean(raw)]
  const out = []
  for (let i = at + 1; i < body.length; i += 1) {
    const line = body[i]
    if (line.trim() === '') continue
    const item = line.match(/^ {6}-\s*(\S+)\s*$/)
    if (!item) break
    out.push(clean(item[1]))
  }
  return out
}

function matrixKeys(body) {
  const keys = new Map()
  const matrixAt = body.findIndex((l) => /^ {4,}matrix:\s*$/.test(l))
  if (matrixAt === -1) return keys
  for (let i = matrixAt + 1; i < body.length; i += 1) {
    const line = body[i]
    if (line.trim() === '') continue
    const indent = line.match(/^( *)/)[1].length
    if (indent <= 4) break // left the matrix block
    const inline = line.match(/^\s+([A-Za-z0-9_-]+):\s*\[(.*)\]\s*$/)
    if (inline) {
      keys.set(
        inline[1],
        inline[2].split(',').map((v) => v.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean),
      )
      continue
    }
    // The integration shards are decided by the Change tier job (#1605): a ready head gets
    // [1, 2, 3, 4] and an affected-tier iteration run gets [1]. The required names are the
    // full set, because the gate only reads a ready head.
    if (/^\s+shard:\s*\$\{\{ fromJSON\(needs\.changes\.outputs\.integration_shards\) \}\}\s*$/.test(line)) {
      keys.set('shard', ['1', '2', '3', '4'])
      continue
    }
    const other = line.match(/^\s+([A-Za-z0-9_-]+):\s*\S/)
    if (other) {
      throw new Error(`matrix key ${other[1]} is not an inline list; extend the parser before using it`)
    }
  }
  return keys
}

// A job is required on a pull request head unless its condition rules pull requests out. The two
// forms that do: `event_name != 'pull_request'`, and an equality to any other event, because
// event_name can only hold one value. `event_name != 'push'` does not rule pull requests out - the
// e2e shards say exactly that and they run on every pull request. The parse is deliberately
// conservative, so an exclusion that looks wrong can be checked against the printed list below.
function excludesPullRequests(condition) {
  if (!condition) return false
  if (/github\.event_name\s*!=\s*'pull_request'/.test(condition)) return true
  return /github\.event_name\s*==\s*'(?!pull_request')[a-z_]+'/.test(condition)
}

function expandName(name, matrix) {
  const refs = [...name.matchAll(/\$\{\{\s*matrix\.([A-Za-z0-9_-]+)\s*\}\}/g)].map((m) => m[1])
  if (refs.length === 0) return [name]
  let out = [name]
  for (const key of refs) {
    const values = matrix.get(key)
    if (!values) throw new Error(`job name uses matrix.${key} but no inline matrix list was found`)
    out = out.flatMap((n) =>
      values.map((v) => n.replace(new RegExp(`\\$\\{\\{\\s*matrix\\.${key}\\s*\\}\\}`, 'g'), v)),
    )
  }
  return out
}

export function requiredChecks(paths = WORKFLOWS) {
  const required = []
  const excluded = []
  for (const path of paths) {
    for (const job of jobsOf(path)) {
      // GitHub names a check after the job's `name:` when it has one and after the job id when it
      // does not, so both forms are derived. Skipping an unnamed job would leave it required by
      // nothing and warned about by nothing.
      const name = field(job.body, 'name') || job.id
      const condition = field(job.body, 'if') || ''
      if (excludesPullRequests(condition)) {
        excluded.push({ name, workflow: path.split('/').pop(), condition })
        continue
      }
      // Jobs the docs tier can legitimately skip. Their absence is only acceptable when the diff
      // is documentation, which the gate decides from the pull request's own file list.
      //
      // `changes` may be the only dependency or the first of several (`needs: [changes, ...]`, which
      // is how a job waits for the test images as well as for the tier, #1751). Either form is a
      // tier dependency; reading only the scalar form silently turned every database job into an
      // always-required one, which is the drift this file exists to catch.
      // A reusable-workflow call (`uses:`) is a producer the suite depends on, not evidence about
      // the head. The jobs that consume it declare `needs:` on it, so a failed mirror already
      // blocks them; requiring its check as well only makes every head cut before the call was
      // added unmergeable until it merges `dev` in (#1751 follow-up) - a head-versus-list mismatch
      // of the same kind as #1700, not a safety property.
      const uses = field(job.body, 'uses')
      if (uses) {
        excluded.push({
          name,
          workflow: path.split('/').pop(),
          condition: `reusable workflow call (${uses}); its consumers need it`,
        })
        continue
      }
      const tierGated = job.id !== TIER_JOB && needsOf(job.body).includes(TIER_JOB)
      // `template` is the raw `name:` as written, matrix expressions and all. A skipped job never
      // expands its matrix, so GitHub publishes ONE check under the template name - and on a docs
      // tier every matrix job in this file is skipped. The gate matches a required name exactly, so
      // without the template a docs-only head could never satisfy the ten matrix names.
      for (const expanded of expandName(name, matrixKeys(job.body))) {
        required.push({ name: expanded, template: name, workflow: path.split('/').pop(), tierGated })
      }
    }
  }
  const seen = new Set()
  for (const r of required) {
    if (seen.has(r.name)) throw new Error(`two jobs produce the check name "${r.name}"`)
    seen.add(r.name)
  }
  return { required: required.sort((a, b) => a.name.localeCompare(b.name)), excluded }
}

/**
 * Which manifest a pull request is judged against (#1781).
 *
 * The rule stays the base branch's manifest (#1681): a branch must not certify itself. The one
 * exception is a release pull request, recognised by shape alone - base `main`, head a `release/*`
 * branch - whose head descends from the base, so nothing is certified that the base did not already
 * contain. That class is judged against the candidate's workflows, because the candidate is about to
 * become the base: judged against the base it deadlocks the moment the release renames a check or
 * changes a shard count, requiring names the candidate can never produce. A release-shaped head
 * that does not descend from the base gets no exception, and neither does anything else, whatever
 * its branch is called.
 */
export function manifestSource({ baseRef, headRef, headDescendsFromBase }) {
  const releaseShape = baseRef === 'main' && /^release\/.+/.test(headRef || '')
  if (releaseShape && headDescendsFromBase) {
    return {
      source: 'candidate',
      reason: `release pull request (${headRef} into main) whose head descends from the base`,
    }
  }
  if (releaseShape) {
    return {
      source: 'base',
      reason: `release-shaped head ${headRef} does not descend from main, so no exception applies`,
    }
  }
  return { source: 'base', reason: `not a release pull request (${headRef} into ${baseRef})` }
}

function argValue(argv, flag) {
  const at = argv.indexOf(flag)
  if (at === -1) return null
  const value = argv[at + 1]
  if (!value || value.startsWith('--')) throw new Error(`${flag} needs a value`)
  return value
}

if (process.argv[1] && process.argv[1].endsWith('gate-required-checks.mjs')) {
  const argv = process.argv.slice(2)
  if (argv.includes('--manifest-source')) {
    // Printed as `key=value` lines so the gate workflow can append them to $GITHUB_OUTPUT.
    const { source, reason } = manifestSource({
      baseRef: argValue(argv, '--base-ref'),
      headRef: argValue(argv, '--head-ref'),
      headDescendsFromBase: argValue(argv, '--descendant') === 'true',
    })
    console.log(`source=${source}`)
    console.log(`reason=${reason}`)
  } else {
  // `--root` reads the workflows under another checkout (the release candidate's, #1781). The
  // generator itself always runs from the base branch; only the workflow files move.
  const root = argValue(argv, '--root')
  const { required, excluded } = requiredChecks(
    root ? WORKFLOWS.map((path) => join(root, path)) : WORKFLOWS,
  )
  const exclusionLines = excluded.map(
    (e) => `  not required on a pull request: ${e.name} (${e.workflow}: ${e.condition})`,
  )
  if (process.argv.includes('--check')) {
    const expected = JSON.parse(readFileSync(EXPECTED_PATH, 'utf8')).required
    const key = (r) => `${r.name}|${r.template}|${r.tierGated ? 'tier' : 'always'}`
    const have = new Set(required.map(key))
    const want = new Set(expected.map(key))
    const missing = [...want].filter((k) => !have.has(k))
    const extra = [...have].filter((k) => !want.has(k))
    if (missing.length || extra.length) {
      console.error(`${EXPECTED_PATH} is out of date with the workflows.`)
      for (const m of missing) console.error(`  no longer produced: ${m}`)
      for (const e of extra) console.error(`  new and not expected: ${e}`)
      console.error(
        '\nThe merge gate requires these checks on every head it evaluates. If the change is ' +
          'deliberate, regenerate with `node ./scripts/gate-required-checks.mjs --write` and say ' +
          'why in the commit message.',
      )
      process.exit(1)
    }
    console.log(`gate required checks match the workflows (${required.length} checks)`)
    for (const line of exclusionLines) console.log(line)
  } else if (process.argv.includes('--write')) {
    const body = {
      note: 'Generated by scripts/gate-required-checks.mjs --write. Do not hand-edit.',
      required,
      excluded: excluded.map(({ name, workflow }) => ({ name, workflow })),
    }
    process.stdout.write(`${JSON.stringify(body, null, 2)}\n`)
  } else {
    process.stdout.write(`${JSON.stringify({ required, excluded })}\n`)
  }
  }
}
