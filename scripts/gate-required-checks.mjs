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

import { readFileSync } from 'node:fs'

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

function field(body, key) {
  const line = body.find((l) => new RegExp(`^ {4}${key}:\\s*\\S`).test(l))
  return line ? line.replace(new RegExp(`^ {4}${key}:\\s*`), '').trim() : null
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

export function requiredChecks() {
  const required = []
  const excluded = []
  for (const path of WORKFLOWS) {
    for (const job of jobsOf(path)) {
      // GitHub names a check after the job's `name:` when it has one and after the job id when it
      // does not, so both forms are derived. Skipping an unnamed job would leave it required by
      // nothing and warned about by nothing.
      let name = field(job.body, 'name') || job.id
      // A reusable workflow publishes `<caller job name> / <called job name>`, and the gate matches
      // names exactly. Reading only the caller's `name:` produced a check name that never exists on
      // any head, which is a gate that refuses everything (#1756): it happened the first time this
      // file met a `uses:` job, so the name is now resolved from the called workflow.
      const uses = field(job.body, 'uses')
      if (uses && uses.startsWith('./')) {
        const calledPath = uses.slice(2)
        const calledJobs = jobsOf(calledPath)
        if (calledJobs.length !== 1) {
          throw new Error(
            `${calledPath}: ${calledJobs.length} jobs; this parser knows how to name a call to a ` +
              'workflow with exactly one job. Extend it before calling this one.',
          )
        }
        const called = calledJobs[0]
        name = `${name} / ${field(called.body, 'name') || called.id}`
      }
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
      const tierGated =
        job.id !== TIER_JOB && /needs:\s*(\[[^\]]*\bchanges\b|changes\b)/.test(job.body.join('\n'))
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

if (process.argv[1] && process.argv[1].endsWith('gate-required-checks.mjs')) {
  const { required, excluded } = requiredChecks()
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
