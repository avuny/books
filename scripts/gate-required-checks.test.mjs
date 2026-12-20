import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { manifestSource, requiredChecks } from './gate-required-checks.mjs'

/**
 * The generator's reading of workflow structure, exercised against the shapes GitHub actually accepts.
 *
 * Every bug in this file has had the same consequence: a required check name that no head can produce,
 * which fails closed on every pull request in the fleet and reads like a defect in each of them
 * (#1756, #1758, #1759). So each case below is a shape the parser got wrong once, written the way a
 * person would write it in `tests.yml`, not the way the parser happened to expect.
 *
 * Probes are built from single-quoted lines rather than template literals, because the YAML contains
 * `${{ ... }}` and a template literal would interpolate it.
 */

const workflow = (jobs) => ['on: pull_request', 'jobs:', ...jobs].join('\n')

function parse(lines) {
  const dir = mkdtempSync(join(tmpdir(), 'gate-checks-'))
  const path = join(dir, 'probe.yml')
  writeFileSync(path, workflow(lines), 'utf8')
  return requiredChecks([path])
}

test('a plain job is required under its name', () => {
  const out = parse([
    '  unit:',
    '    name: Unit tests',
    '    runs-on: ubuntu-latest',
    '    steps: []',
  ])
  assert.deepEqual(
    out.required.map((r) => r.name),
    ['Unit tests'],
  )
  assert.equal(out.required[0].tierGated, false)
})

test('a quoted name is published without its quotes', () => {
  // GitHub strips the quotes when it names the check. A manifest that keeps them requires a name no
  // head produces, which is #1756 in a different costume.
  const out = parse([
    '  a:',
    '    name: "Quoted: name"',
    '    runs-on: ubuntu-latest',
    '    steps: []',
  ])
  assert.deepEqual(
    out.required.map((r) => r.name),
    ['Quoted: name'],
  )
})

test('a condition that merely ends with a quote is not unquoted', () => {
  const out = parse([
    '  a:',
    '    name: Main only',
    "    if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'",
    '    runs-on: ubuntu-latest',
    '    steps: []',
  ])
  assert.deepEqual(out.required, [])
  assert.match(out.excluded[0].condition, /refs\/heads\/main'$/)
})

test('a block-scalar condition is folded into one readable string', () => {
  const out = parse([
    '  a:',
    '    name: Blocked condition',
    '    if: |',
    "      github.event_name != 'pull_request' &&",
    "      github.ref == 'refs/heads/main'",
    '    runs-on: ubuntu-latest',
    '    steps: []',
  ])
  assert.deepEqual(out.required, [])
  assert.match(out.excluded[0].condition, /github\.event_name != 'pull_request'/)
})

test('needs as a scalar, an inline list and a block list all mark a tier dependency', () => {
  const forms = {
    scalar: ['    needs: changes'],
    inline: ['    needs: [changes, other]'],
    block: ['    needs:', '      - changes', '      - other'],
  }
  for (const [label, needs] of Object.entries(forms)) {
    const out = parse([
      '  other:',
      '    name: Other',
      '    runs-on: ubuntu-latest',
      '    steps: []',
      '  gated:',
      '    name: Gated job',
      ...needs,
      '    runs-on: ubuntu-latest',
      '    steps: []',
    ])
    const gated = out.required.find((r) => r.name === 'Gated job')
    assert.ok(gated, `job parsed for the ${label} form`)
    assert.equal(gated.tierGated, true, `tier dependency recognised for the ${label} form`)
  }
})

test('a job with no needs is not a tier dependency', () => {
  const out = parse([
    '  a:',
    '    name: Always',
    '    runs-on: ubuntu-latest',
    '    steps: []',
  ])
  assert.equal(out.required[0].tierGated, false)
})

test('a reusable-workflow call is excluded, and says why', () => {
  // #1755's decision: a job that only calls another workflow is not a merge check of its own, because
  // its consumers are. Composing its published name would be dead code while that decision stands.
  const out = parse([
    '  mirror:',
    '    name: Mirror the test images',
    '    uses: ./.github/workflows/mirror.yml',
  ])
  assert.deepEqual(out.required, [])
  assert.equal(out.excluded.length, 1)
  assert.equal(out.excluded[0].name, 'Mirror the test images')
  assert.match(out.excluded[0].condition, /reusable workflow call/)
})

test('a matrix name expands to one check per value', () => {
  const out = parse([
    '  shards:',
    '    name: Shard (${{ matrix.shard }}/2)',
    '    runs-on: ubuntu-latest',
    '    strategy:',
    '      matrix:',
    '        shard: [1, 2]',
    '    steps: []',
  ])
  assert.deepEqual(
    out.required.map((r) => r.name).sort(),
    ['Shard (1/2)', 'Shard (2/2)'],
  )
})

test('a matrix key the parser cannot read fails instead of guessing', () => {
  assert.throws(
    () =>
      parse([
        '  shards:',
        '    name: Shard (${{ matrix.shard }})',
        '    runs-on: ubuntu-latest',
        '    strategy:',
        '      matrix:',
        '        shard: ${{ fromJSON(needs.tier.outputs.shards) }}',
        '    steps: []',
      ]),
    /matrix key shard is not an inline list/,
  )
})

test('two jobs producing the same check name is an error', () => {
  assert.throws(
    () =>
      parse([
        '  a:',
        '    name: Same',
        '    runs-on: ubuntu-latest',
        '    steps: []',
        '  b:',
        '    name: Same',
        '    runs-on: ubuntu-latest',
        '    steps: []',
      ]),
    /two jobs produce the check name/,
  )
})

/**
 * The release deadlock (#1781), pinned. The base manifest names two shards, the candidate renamed
 * them to three; judged against the base, the candidate is required to produce names it never will.
 * A release-shaped head descending from the base is judged against its own manifest, and everything
 * else - a feature branch, a release-shaped head that does not descend - stays on the base's.
 */
const shardWorkflow = (total) => [
  '  e2e:',
  `    name: Web e2e tests (\${{ matrix.shard }}/${total})`,
  '    runs-on: ubuntu-latest',
  '    strategy:',
  '      matrix:',
  `        shard: [${Array.from({ length: total }, (_, i) => i + 1).join(', ')}]`,
  '    steps: []',
]

function manifestFile(total) {
  const dir = mkdtempSync(join(tmpdir(), 'gate-manifest-'))
  const path = join(dir, 'tests.yml')
  writeFileSync(path, workflow(shardWorkflow(total)), 'utf8')
  return path
}

test('a release head that renames a check is judged against the candidate manifest', () => {
  const base = manifestFile(2)
  const candidate = manifestFile(3)
  const decision = manifestSource({
    baseRef: 'main',
    headRef: 'release/v0.11.0',
    headDescendsFromBase: true,
  })
  assert.equal(decision.source, 'candidate')
  const judged = requiredChecks([decision.source === 'candidate' ? candidate : base])
  assert.deepEqual(
    judged.required.map((r) => r.name),
    ['Web e2e tests (1/3)', 'Web e2e tests (2/3)', 'Web e2e tests (3/3)'],
  )
})

test('a feature branch is still judged against the base manifest', () => {
  for (const shape of [
    { baseRef: 'dev', headRef: 'bot-013/1781-release-gate-manifest', headDescendsFromBase: true },
    { baseRef: 'main', headRef: 'bot-013/fix', headDescendsFromBase: true },
    { baseRef: 'dev', headRef: 'release/v0.11.0', headDescendsFromBase: true },
  ]) {
    assert.equal(manifestSource(shape).source, 'base', JSON.stringify(shape))
  }
})

test('a release-shaped head that does not descend from the base gets no exception', () => {
  const decision = manifestSource({
    baseRef: 'main',
    headRef: 'release/v0.11.0',
    headDescendsFromBase: false,
  })
  assert.equal(decision.source, 'base')
  assert.match(decision.reason, /does not descend/)
})

test('an empty release suffix is not a release branch', () => {
  assert.equal(
    manifestSource({ baseRef: 'main', headRef: 'release/', headDescendsFromBase: true }).source,
    'base',
  )
  assert.equal(
    manifestSource({ baseRef: 'main', headRef: 'release', headDescendsFromBase: true }).source,
    'base',
  )
})
