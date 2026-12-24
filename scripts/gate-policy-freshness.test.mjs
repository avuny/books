import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import {
  WORKFLOW_PATH,
  assertPolicyFreshness,
  policyFreshness,
  readWorkflowAtRef,
  workflowRefParts,
} from './gate-policy-freshness.mjs'

const BASE_COPY = 'name: Merge gate\n# the policy on the pull request base branch\n'
const STALE_COPY = 'name: Merge gate\n# the pre-#2109 copy that only ever needed one record\n'

const env = (ref) => ({
  GITHUB_WORKFLOW_REF: `avuny/books/${WORKFLOW_PATH}@${ref}`,
  GITHUB_REPOSITORY: 'avuny/books',
  GITHUB_TOKEN: 'token',
})

test('workflowRefParts splits the executing workflow file from the ref it came from', () => {
  assert.deepEqual(workflowRefParts(`avuny/books/${WORKFLOW_PATH}@refs/heads/main`), {
    path: `avuny/books/${WORKFLOW_PATH}`,
    ref: 'refs/heads/main',
  })
  assert.equal(workflowRefParts(''), null)
  assert.equal(workflowRefParts(undefined), null)
  assert.equal(workflowRefParts('no-ref-here'), null)
})

test('a local run with no GITHUB_WORKFLOW_REF is not checked and does not fail', async () => {
  const result = await policyFreshness({ env: {}, readAt: () => assert.fail('must not read') })
  assert.equal(result.checked, false)
  assert.equal(result.same, true)
})

test('the comment path running the default branch copy is refused', async () => {
  const result = await policyFreshness({
    env: env('refs/heads/main'),
    readLocal: () => BASE_COPY,
    readAt: (ref) => {
      assert.equal(ref, 'refs/heads/main')
      return STALE_COPY
    },
  })
  assert.equal(result.checked, true)
  assert.equal(result.same, false)
  assert.equal(result.ref, 'refs/heads/main')
  assert.match(result.reason, /refs\/heads\/main/)
  assert.match(result.reason, /#2125/)
})

test('a workflow that is not the merge gate is not judged, even with a different file at that ref', async () => {
  const result = await policyFreshness({
    env: {
      GITHUB_WORKFLOW_REF: 'avuny/books/.github/workflows/tests.yml@refs/pull/2125/merge',
      GITHUB_REPOSITORY: 'avuny/books',
      GITHUB_TOKEN: 'token',
    },
    readLocal: () => BASE_COPY,
    readAt: () => assert.fail('must not read the merge gate file for another workflow'),
  })
  assert.equal(result.checked, false)
  assert.equal(result.same, true)
  assert.match(result.reason, /is not \.github\/workflows\/merge-gate\.yml/)
})

test('a pull_request run on the same policy is allowed', async () => {
  const result = await policyFreshness({
    env: env('refs/pull/2120/merge'),
    readLocal: () => BASE_COPY,
    readAt: () => BASE_COPY,
  })
  assert.equal(result.same, true)
  assert.equal(result.checked, true)
})

test('a dispatch from the base branch is allowed', async () => {
  const result = await policyFreshness({
    env: env('refs/heads/dev'),
    readLocal: () => BASE_COPY,
    readAt: () => BASE_COPY,
  })
  assert.equal(result.same, true)
})

test('a dispatch from any other ref is refused, which is the warning in merge-gate.cjs made a stop', async () => {
  const result = await policyFreshness({
    env: env('refs/heads/bot-010/2125-gate-policy-freshness'),
    readLocal: () => BASE_COPY,
    readAt: () => STALE_COPY,
  })
  assert.equal(result.same, false)
  assert.match(result.reason, /bot-010\/2125/)
})

test('it fails closed when the executing file cannot be read at all', async () => {
  const result = await policyFreshness({
    env: env('refs/heads/main'),
    readLocal: () => BASE_COPY,
    readAt: () => {
      throw new Error('reading the file returned 403 Forbidden')
    },
  })
  assert.equal(result.checked, true)
  assert.equal(result.same, false)
  assert.match(result.reason, /could not be read/)
  assert.match(result.reason, /403/)
})

test('assertPolicyFreshness throws on a stale copy and stays quiet when it matches', async () => {
  await assert.rejects(
    () =>
      assertPolicyFreshness({
        env: env('refs/heads/main'),
        readLocal: () => BASE_COPY,
        readAt: () => STALE_COPY,
        log: () => {},
      }),
    /publishes nothing instead/,
  )
  const lines = []
  await assertPolicyFreshness({
    env: env('refs/heads/dev'),
    readLocal: () => BASE_COPY,
    readAt: () => BASE_COPY,
    log: (line) => lines.push(line),
  })
  assert.equal(lines.length, 1)
  assert.match(lines[0], /gate-policy-freshness: the workflow file that ran is the base branch's copy/)
})

test('the required-check list is refused, not printed, when the workflow file is not the base copy', () => {
  // End to end through the real CLI, with no token so the read fails closed instead of reaching
  // the network: the step must exit non-zero and write nothing to stdout, because the gate turns an
  // empty list into a failure and publishes no check row at all.
  const run = spawnSync(process.execPath, ['./scripts/gate-required-checks.mjs'], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GITHUB_WORKFLOW_REF: `avuny/books/${WORKFLOW_PATH}@refs/heads/main`,
      GITHUB_REPOSITORY: 'avuny/books',
      GITHUB_TOKEN: '',
    },
  })
  assert.notEqual(run.status, 0)
  assert.equal(run.stdout.trim(), '')
  assert.match(run.stderr, /could not be read|GITHUB_TOKEN/)
})

test('the same CLI still prints the list when there is no executing workflow file to compare', () => {
  const run = spawnSync(process.execPath, ['./scripts/gate-required-checks.mjs'], {
    encoding: 'utf8',
    env: { ...process.env, GITHUB_WORKFLOW_REF: '' },
  })
  assert.equal(run.status, 0, run.stderr)
  const parsed = JSON.parse(run.stdout)
  assert.ok(Array.isArray(parsed.required) && parsed.required.length > 0)
  assert.ok(readFileSync('./scripts/gate-required-checks.expected.json', 'utf8').length > 0)
})

test('the contents call asks for the repository-relative path, never the doubled one', async () => {
  // The defect this replaces: `parts.path` is `avuny/books/.github/workflows/merge-gate.yml`, and
  // composing `repos/<repo>/contents/<path>` with it asks for `contents/avuny/books/.github/...`.
  // That path cannot exist, the read throws, the check fails closed, and the gate stops certifying
  // anything on every run. Assert the URL itself, not a mock of the URL.
  let seen = null
  const fetchImpl = async (url) => {
    seen = url
    return { ok: true, status: 200, statusText: 'OK', text: async () => 'name: Merge gate\n' }
  }
  const body = await readWorkflowAtRef({
    ref: 'refs/heads/main',
    path: WORKFLOW_PATH,
    repository: 'avuny/books',
    token: 'token',
    fetchImpl,
  })
  assert.equal(body, 'name: Merge gate\n')
  assert.equal(
    seen,
    `https://api.github.com/repos/avuny/books/contents/${WORKFLOW_PATH}?ref=refs%2Fheads%2Fmain`,
  )
  assert.ok(!seen.includes('contents/avuny/books'), 'the repository prefix must not be doubled')
  const pathPart = seen.replace(/^https:\/\//, '')
  assert.ok(!pathPart.includes('//'), 'no doubled slash in the composed path')
})

test('the reader surfaces the HTTP status when the contents call is not ok', async () => {
  await assert.rejects(
    () =>
      readWorkflowAtRef({
        ref: 'refs/heads/main',
        path: WORKFLOW_PATH,
        repository: 'avuny/books',
        token: 'token',
        fetchImpl: async () => ({ ok: false, status: 404, statusText: 'Not Found' }),
      }),
    /404 Not Found/,
  )
})

test('through the real reader, the default path builds the URL from the repository and the file', async () => {
  // No `readAt` injected: this drives `policyFreshness` through `readWorkflowAtRef` and its real
  // `fetch`, stubbed here, so the URL construction is exercised rather than bypassed.
  const calls = []
  const original = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    calls.push({ url, auth: init?.headers?.authorization })
    return { ok: true, status: 200, statusText: 'OK', text: async () => BASE_COPY }
  }
  try {
    const result = await policyFreshness({
      env: {
        GITHUB_WORKFLOW_REF: `avuny/books/${WORKFLOW_PATH}@refs/heads/main`,
        GITHUB_REPOSITORY: 'avuny/books',
        GITHUB_TOKEN: 'token',
      },
      readLocal: () => BASE_COPY,
    })
    assert.equal(result.checked, true)
    assert.equal(result.same, true)
  } finally {
    globalThis.fetch = original
  }
  assert.equal(calls.length, 1)
  assert.equal(
    calls[0].url,
    `https://api.github.com/repos/avuny/books/contents/${WORKFLOW_PATH}?ref=refs%2Fheads%2Fmain`,
  )
  assert.equal(calls[0].auth, 'Bearer token')
})
