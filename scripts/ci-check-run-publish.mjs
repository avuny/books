// Publishing the tier onto this job's own check run is the last write the `Change tier` job makes,
// and it gates everything downstream: when that write dies, GitHub fails the job, the rest of the
// dev tier is skipped, and `dev` shows a red that says nothing about the head (#2153). A plain
// re-run came back green on the same head, so the write is transiently unreliable and the honest
// cure is a bounded retry on the transient class only.
//
// Two rules this file exists to keep, both learned from the bug it fixes:
//
//  1. A retry that swallows a real 4xx is worse than the bug. A 422 on this PATCH means what we
//     send is wrong, and retrying it three times only turns a loud defect into a quiet one. Only
//     server-side failures and transport drops are retried; every 4xx is rethrown on the first
//     attempt.
//  2. Every attempt is logged with what happened and why the next one was allowed. The failure
//     mode here was a step that reported the wrong thing about itself, so the cure must not become
//     another step that reports one outcome for three tries.
//
// The retry lives here rather than inline in the workflow so the failing directions can be proved
// by running them (`scripts/ci-check-run-publish.test.mjs`, run by the unit job).

const TRANSIENT_CODES = new Set([
  'ENOTFOUND',
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'EPIPE',
  'UND_ERR_SOCKET',
  'UND_ERR_CONNECT_TIMEOUT',
])

/**
 * True only for failures a retry can plausibly cure: a 5xx from the API, or a transport failure
 * with no HTTP status at all. Anything carrying a 4xx status is a defect in the request.
 */
export function isTransient(error) {
  if (!error || typeof error !== 'object') return false
  const status = typeof error.status === 'number' ? error.status : undefined
  if (status !== undefined) return status >= 500
  if (TRANSIENT_CODES.has(error.code)) return true
  // Octokit surfaces transport drops as a bare `fetch failed` with the cause attached.
  if (typeof error.message === 'string' && /fetch failed|socket hang up|network/i.test(error.message)) {
    return true
  }
  return false
}

function describe(error) {
  if (!error || typeof error !== 'object') return String(error)
  const status = typeof error.status === 'number' ? `status ${error.status}` : ''
  const code = typeof error.code === 'string' ? error.code : ''
  const message = typeof error.message === 'string' ? error.message : ''
  const parts = [status, code, message].filter(Boolean)
  return parts.length > 0 ? parts.join(' / ') : String(error)
}

/**
 * Run `publish` with a bounded retry.
 *
 * @param {object} options
 * @param {() => Promise<unknown>} options.publish  the write to attempt
 * @param {(line: string) => void} [options.log]    sink for the per-attempt record
 * @param {number} [options.attempts]               total attempts, retries included
 * @param {(ms: number) => Promise<void>} [options.sleep]  backoff, injectable so tests do not wait
 * @param {number} [options.backoffMs]              first backoff; doubles per retry
 */
export async function publishWithRetry({
  publish,
  log = (line) => console.log(line),
  attempts = 3,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  backoffMs = 1000,
} = {}) {
  if (typeof publish !== 'function') throw new TypeError('publishWithRetry needs a publish function')
  if (!Number.isInteger(attempts) || attempts < 1) throw new TypeError('attempts must be a positive integer')

  let lastError
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    log(`publishing the tier onto the Change tier check run: attempt ${attempt} of ${attempts}`)
    try {
      const result = await publish()
      log(`attempt ${attempt} of ${attempts} succeeded`)
      return result
    } catch (error) {
      lastError = error
      const transient = isTransient(error)
      const more = attempt < attempts
      if (!transient) {
        // Loud and immediate: a 4xx is our defect, not GitHub's weather.
        log(`attempt ${attempt} of ${attempts} failed (${describe(error)}) - not retried: only 5xx and transport failures are transient`)
        throw error
      }
      if (!more) {
        log(`attempt ${attempt} of ${attempts} failed (${describe(error)}) - no attempts left, failing the job`)
        break
      }
      const wait = backoffMs * 2 ** (attempt - 1)
      log(`attempt ${attempt} of ${attempts} failed (${describe(error)}) - transient, retrying in ${wait}ms`)
      await sleep(wait)
    }
  }
  throw lastError
}
