// A gate is only the gate when it runs the base branch's workflow file (#2125).
//
// GitHub picks a workflow's file by event: a `pull_request` run uses the pull ref's copy, while
// `issue_comment`, `pull_request_review`, `schedule`, `workflow_run` and `repository_dispatch` all
// run the DEFAULT branch's copy. A review record is a comment, so the normal path for a record is
// the one that runs `main`'s file - and on 2026-12-24 that file was the pre-#2109 copy with a
// one-record floor, which published a green `Merge gate` over a `pull_request` run that had
// correctly said two records were required (#2120, #2125).
//
// The workflow file cannot be chosen from inside the run. What can be chosen is whether the run
// publishes a verdict at all: this module compares the file that actually executed with the copy in
// the checkout the run is using (the pull request's base branch) and refuses when they differ. The
// refusal happens in the step that produces the required-check list, which is upstream of the
// publish, so a stale run fails without writing a check row - "no verdict" rather than an older one.
//
// It fails closed. A gate that cannot verify which policy it is running must not certify a head,
// the same way the sensitive-class classifier refuses when it cannot be loaded.

import { readFileSync } from 'node:fs'

export const WORKFLOW_PATH = '.github/workflows/merge-gate.yml'

/**
 * Splits `owner/repo/.github/workflows/merge-gate.yml@refs/heads/main` into its path and ref.
 * Returns null when the value is absent or has no ref, which is the local-run case.
 */
export function workflowRefParts(workflowRef) {
  if (typeof workflowRef !== 'string' || workflowRef === '') return null
  const at = workflowRef.lastIndexOf('@')
  if (at <= 0 || at === workflowRef.length - 1) return null
  return { path: workflowRef.slice(0, at), ref: workflowRef.slice(at + 1) }
}

/**
 * Reads the workflow file at a ref through the contents API. Kept separate so the test can supply
 * its own reader instead of reaching the network.
 */
export async function readWorkflowAtRef({ ref, path, repository, token, fetchImpl = fetch }) {
  if (!repository) throw new Error('GITHUB_REPOSITORY is not set, so the workflow file cannot be read')
  if (!token) throw new Error('GITHUB_TOKEN is not set, so the workflow file cannot be read')
  const url =
    `https://api.github.com/repos/${repository}/contents/${path}` +
    `?ref=${encodeURIComponent(ref)}`
  const response = await fetchImpl(url, {
    headers: {
      accept: 'application/vnd.github.raw',
      authorization: `Bearer ${token}`,
      'user-agent': 'avuny-merge-gate-policy-freshness',
    },
  })
  if (!response.ok) {
    throw new Error(`reading ${path} at ${ref} returned ${response.status} ${response.statusText}`)
  }
  return await response.text()
}

/**
 * Compares the executing workflow file with the one in this checkout. Never throws for a missing
 * GITHUB_WORKFLOW_REF: a local run has no executing workflow file to compare, and the CLI is also
 * used by tests and by `--check`.
 */
export async function policyFreshness({
  env = process.env,
  readLocal = (path) => readFileSync(path, 'utf8'),
  readAt,
} = {}) {
  const parts = workflowRefParts(env.GITHUB_WORKFLOW_REF)
  if (!parts) {
    return { checked: false, same: true, reason: 'no GITHUB_WORKFLOW_REF in the environment' }
  }
  // Only the merge gate's own run is being judged. Another workflow that happens to run this script
  // - `tests.yml` running `--check`, or a test spawning the CLI - is not a gate verdict, and
  // comparing its file against the merge gate's would refuse work that has nothing to do with it.
  if (!parts.path.endsWith(WORKFLOW_PATH)) {
    return {
      checked: false,
      same: true,
      reason: `the executing workflow is not ${WORKFLOW_PATH} (${parts.path})`,
    }
  }
  const reader =
    readAt ??
    ((ref, path) =>
      readWorkflowAtRef({
        ref,
        path,
        repository: env.GITHUB_REPOSITORY,
        token: env.GITHUB_TOKEN,
      }))
  let running
  try {
    // Always the repository-relative path, never `parts.path`: GITHUB_WORKFLOW_REF carries
    // `owner/repo/.github/...`, and passing that to the contents API doubles the repository prefix
    // into `contents/avuny/books/.github/...`, which cannot exist. The read then throws, the check
    // fails closed, and the gate stops certifying anything on every run - the opposite of the
    // intent (#2127 review, agent-028 and agent-001).
    running = await reader(parts.ref, WORKFLOW_PATH)
  } catch (error) {
    return {
      checked: true,
      same: false,
      ref: parts.ref,
      reason:
        `the workflow file that ran (${parts.ref}) could not be read, so there is no way to tell ` +
        `whether it is the base branch's policy: ${error.message}`,
    }
  }
  const local = readLocal(WORKFLOW_PATH)
  if (running === local) {
    return { checked: true, same: true, ref: parts.ref }
  }
  return {
    checked: true,
    same: false,
    ref: parts.ref,
    reason:
      `the workflow file that ran is the copy at ${parts.ref}, which is not the copy on this pull ` +
      `request's base branch. That run would publish a verdict from a different policy than the ` +
      `one being merged into, so it publishes nothing instead (#2125). Re-run the gate from the ` +
      `base branch: gh workflow run merge-gate.yml --ref <base> -f pr=<number>.`,
  }
}

/**
 * Throws when the executing workflow file is not the base branch's copy. The caller writes the
 * required-check list to stdout, and the step that calls it captures that output - so throwing
 * here is what keeps a stale run from publishing anything.
 */
export async function assertPolicyFreshness(options = {}) {
  const result = await policyFreshness(options)
  const log = options.log ?? ((line) => console.error(line))
  if (!result.same) throw new Error(result.reason)
  if (result.checked) {
    log(`gate-policy-freshness: the workflow file that ran is the base branch's copy (${result.ref})`)
  }
  return result
}
