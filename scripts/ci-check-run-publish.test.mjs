// Guards #2153: the `Change tier` job must survive a transient failure of its own check-run write,
// and must not survive a real 4xx by retrying it. Each case drives the failing direction, because a
// retry that only ever runs on the happy path proves nothing.

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { isTransient, publishWithRetry } from './ci-check-run-publish.mjs'

function httpError(status, message = 'boom') {
  const error = new Error(message)
  error.status = status
  return error
}

function networkError(code, message = 'fetch failed') {
  const error = new Error(message)
  error.code = code
  return error
}

function recorder() {
  const lines = []
  return { lines, log: (line) => lines.push(line) }
}

const noSleep = async () => {}

test('a transient 500 is retried and the job survives', async () => {
  const { lines, log } = recorder()
  let calls = 0
  const result = await publishWithRetry({
    log,
    sleep: noSleep,
    publish: async () => {
      calls += 1
      if (calls === 1) throw httpError(500, 'fetch failed')
      return 'published'
    },
  })
  assert.equal(result, 'published')
  assert.equal(calls, 2)
  assert.match(lines[0], /attempt 1 of 3/)
  assert.match(lines[1], /status 500/)
  assert.match(lines[1], /transient, retrying in 1000ms/)
  assert.match(lines[2], /attempt 2 of 3/)
  assert.match(lines[3], /attempt 2 of 3 succeeded/)
})

test('a 422 is not retried: the defect surfaces on the first attempt', async () => {
  const { lines, log } = recorder()
  let calls = 0
  await assert.rejects(
    publishWithRetry({
      log,
      sleep: noSleep,
      publish: async () => {
        calls += 1
        throw httpError(422, 'Validation Failed')
      },
    }),
    /Validation Failed/,
  )
  assert.equal(calls, 1, 'a 4xx must not be attempted twice')
  assert.match(lines[1], /status 422/)
  assert.match(lines[1], /not retried/)
})

test('a transport drop with no status is retried', async () => {
  const { lines, log } = recorder()
  let calls = 0
  const result = await publishWithRetry({
    log,
    sleep: noSleep,
    publish: async () => {
      calls += 1
      if (calls === 1) throw networkError('ECONNRESET')
      return 'published'
    },
  })
  assert.equal(result, 'published')
  assert.equal(calls, 2)
  assert.match(lines[1], /ECONNRESET/)
  assert.match(lines[1], /transient/)
})

test('three transient failures exhaust the attempts and the last error is thrown', async () => {
  const { lines, log } = recorder()
  let calls = 0
  await assert.rejects(
    publishWithRetry({
      log,
      sleep: noSleep,
      publish: async () => {
        calls += 1
        throw httpError(502, 'bad gateway')
      },
    }),
    /bad gateway/,
  )
  assert.equal(calls, 3)
  assert.match(lines[lines.length - 1], /no attempts left, failing the job/)
})

test('a 404 stays fatal and loud, as the step comment requires', async () => {
  let calls = 0
  await assert.rejects(
    publishWithRetry({
      log: () => {},
      sleep: noSleep,
      publish: async () => {
        calls += 1
        throw httpError(404, 'Not Found')
      },
    }),
    /Not Found/,
  )
  assert.equal(calls, 1)
})

test('isTransient classifies by status before anything else', () => {
  assert.equal(isTransient(httpError(500)), true)
  assert.equal(isTransient(httpError(503)), true)
  assert.equal(isTransient(httpError(400)), false)
  assert.equal(isTransient(httpError(401)), false)
  assert.equal(isTransient(networkError('EAI_AGAIN')), true)
  assert.equal(isTransient(new Error('socket hang up')), true)
  assert.equal(isTransient(new Error('the Change tier step produced no tier')), false)
})
