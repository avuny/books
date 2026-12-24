import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import test from 'node:test'

const run = (input, args = ['--shard', 'e2e 4/12']) =>
  spawnSync(process.execPath, ['./scripts/check-shard-files.mjs', ...args], {
    input,
    encoding: 'utf8',
  })

test('a shard with files passes and says how many', () => {
  const result = run('apps/web/e2e/a.spec.ts apps/web/e2e/b.spec.ts\n')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /e2e 4\/12 has 2 file\(s\)/)
})

test('a shard handed nothing fails, names the shard, and says why it is a failure', () => {
  const result = run('')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /FAIL e2e 4\/12 was handed no files/)
  assert.match(result.stderr, /whole suite/)
  assert.match(result.stderr, /#2129/)
})

test('whitespace is not a file', () => {
  const result = run('   \n\t\n')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /was handed no files/)
})

test('one file counts as one', () => {
  const result = run('apps/server/src/thing.int.test.ts\n')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /has 1 file\(s\)/)
})

test('without --shard it refuses to run, so a failure can always name its shard', () => {
  const result = run('a.spec.ts\n', [])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /--shard/)
})
