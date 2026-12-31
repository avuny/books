/**
 * Tests for the merge gate's rules (#1076).
 *
 * The gate is the thing that decides whether a pull request may merge, and until this file existed
 * its rules were trusted rather than exercised: #1073 added the conflicted-head rule and the only
 * proof it worked was a harness in a pull request comment, which nobody will run again.
 *
 * The test loads `.github/scripts/merge-gate.cjs` - the file the workflow's stub requires from
 * the base-branch checkout - and runs it against a stubbed `github-script` client. It holds no
 * copy of the rules on purpose: a copy would test the copy.
 *
 * Run: node --test .github/scripts/merge-gate.test.mjs
 */
import assert from "node:assert/strict"
import fs from "node:fs"
import { createRequire } from "node:module"
import { dirname, resolve } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { requiredChecks } from "../../scripts/gate-required-checks.mjs"

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const WORKFLOW = resolve(SCRIPT_DIR, "../workflows/merge-gate.yml")
const REPO_ROOT = resolve(SCRIPT_DIR, "../..")
// The gate loads the commit-identity rule with `require` of an absolute path under the workspace,
// which is what `actions/github-script` gives it. The harness supplies the same thing.
process.env.GITHUB_WORKSPACE = REPO_ROOT
const requireFromHere = createRequire(import.meta.url)

// The gate itself, loaded the way the workflow stub loads it. Throws at import time if the
// file is missing or stops exporting the evaluation, rather than testing nothing.
const gate = requireFromHere("./merge-gate.cjs")
if (typeof gate !== "function") {
  throw new Error(".github/scripts/merge-gate.cjs does not export the gate evaluation function")
}

const HEAD = "abc12345deadbeef00112233"
const SHORT = HEAD.slice(0, 8)
const AUTHOR = "avuny-agent-001[bot]"

const pull = (over = {}) => ({
  number: 999,
  draft: false,
  mergeable_state: "clean",
  base: { ref: "dev" },
  head: { sha: HEAD },
  user: { login: AUTHOR },
  body: "Refs #1",
  ...over,
})

const record = (over = {}) => ({
  user: { login: "avuny-agent-003[bot]" },
  body: `**Bot-003 review, #999 at head \`${SHORT}\`.**\n\nReview: approved`,
  created_at: "2026-12-08T09:00:00Z",
  ...over,
})

const formalReview = (over = {}) => ({
  user: { login: "avuny-agent-010[bot]" },
  state: "APPROVED",
  body: "",
  commit_id: HEAD,
  submitted_at: "2026-12-08T09:00:00Z",
  ...over,
})

/**
 * The checks the gate requires, derived from the workflows by the same script the gate runs
 * (#1340). Holding a list here would be a second copy of the rule, and a green head in these tests
 * would then mean green against a suite that no longer exists.
 */
const REQUIRED = requiredChecks().required

// The e2e shard count is read out of the workflows rather than typed here. It moved from six to ten
// in #1605 and every fixture that spelled "(n/6)" broke with it, which is the same drift
// `gate-required-checks.mjs --check` exists to catch.
const E2E_SHARDS = REQUIRED.filter((check) => check.name.startsWith("Web e2e tests (")).length
const e2eCheck = (n) => `Web e2e tests (${n}/${E2E_SHARDS})`
const ACTIONS_APP = { id: 15368, slug: "github-actions" }
const greenChecks = REQUIRED.map((check) => ({
  name: check.name,
  status: "completed",
  conclusion: "success",
  app: ACTIONS_APP,
}))

// The gate reads its required list from the environment, the same input the workflow step
// passes it, so the harness and the workflow cannot drift on where the list comes from.
process.env.REQUIRED_CHECKS = JSON.stringify({ required: REQUIRED })

/** A green head with one check replaced or removed, for the completeness cases. */
const withCheck = (name, replacement) => {
  const out = greenChecks.filter((check) => check.name !== name)
  if (replacement) out.push({ name, status: "completed", app: ACTIONS_APP, ...replacement })
  return out
}

/**
 * The commits on a head, authored as the App the pull request claims (#1203). `AUTHOR` is
 * `avuny-agent-001[bot]`, and a bot's commits carry its App's numeric id in front of the login, so
 * the default here is the shape a correct head has.
 */
const BOT = {
  name: AUTHOR,
  email: "6086094+avuny-agent-001[bot]@users.noreply.github.com",
}
const botCommit = (over = {}) => ({
  sha: HEAD,
  commit: { author: { ...BOT }, committer: { ...BOT } },
  ...over,
})
const botCommits = [botCommit()]

/**
 * The stubbed `github-script` client. `paginate` throws on a target it does not know rather than
 * returning `[]`: an empty list makes the cases that expect a failure pass while exercising
 * nothing, which is the same silent-empty the extractor guard above prevents, one level down.
 */
const BASE_TIP = "68ec88ad0000000000000000000000000000beef"

const client = ({
  pr,
  reviews = [],
  comments = [],
  checkRuns = greenChecks,
  files,
  commits = botCommits,
  events = [],
  published = [],
  // The stale-base rule (#2162) reads three things: the base branch's tip, the merge base, and the
  // two trees. The defaults describe a branch cut from the tip itself, which is the ordinary case
  // and the one every other case in this file should keep exercising without knowing about it.
  baseTip = BASE_TIP,
  mergeBase = baseTip,
  tipFiles = [],
  // The merge base's own tree, read only when the merge base is behind the tip (#2195). The
  // default is empty, which is the #2162 shape: everything on the tip landed after the cut, so a
  // head missing it is reverting work rather than deleting its own.
  mergeBaseFiles = [],
  headFiles = [],
} = {}) => {
  const changedFiles = files ?? [{ filename: "apps/server/src/api/modules/item/item.service.ts" }]
  const treeOf = (paths) => ({
    data: { tree: paths.map((path) => ({ path, type: "blob", sha: `blob-${path}` })), truncated: false },
  })
  const github = {
    rest: {
      git: {
        getRef: async () => ({ data: { object: { sha: baseTip } } }),
        getTree: async ({ tree_sha }) =>
          treeOf(
            tree_sha === baseTip ? tipFiles : tree_sha === mergeBase ? mergeBaseFiles : headFiles
          ),
      },
      repos: {
        compareCommits: async () => ({ data: { merge_base_commit: { sha: mergeBase } } }),
      },
      pulls: {
        get: async () => ({ data: pr }),
        listReviews: () => {},
        listFiles: () => {},
        listCommits: () => {},
      },
      issues: { listComments: () => {}, listEvents: () => {} },
      checks: {
        listForRef: () => {},
        create: async (args) => {
          published.push(args)
          return { data: {} }
        },
      },
    },
    paginate: async (fn) => {
      if (fn === github.rest.pulls.listReviews) return reviews
      if (fn === github.rest.issues.listComments) return comments
      if (fn === github.rest.checks.listForRef) return checkRuns
      if (fn === github.rest.pulls.listFiles) return changedFiles
      if (fn === github.rest.pulls.listCommits) return commits
      if (fn === github.rest.issues.listEvents) return events
      throw new Error(
        "the gate paginated a target this stub does not recognise. Returning [] here would hand every " +
          "list back empty, and the cases that expect a failure would pass while exercising nothing."
      )
    },
  }
  return github
}

/** Run the gate's own script against a stubbed client and return what it published. */
const run = async (
  pr,
  {
    reviews = [],
    comments = [],
    checkRuns = greenChecks,
    files,
    commits,
    events,
    context: contextOver = null,
    baseTip,
    mergeBase,
    tipFiles,
    mergeBaseFiles,
    headFiles,
  } = {}
) => {
  const published = []
  const failed = []
  const warnings = []
  const github = client({
    pr, reviews, comments, checkRuns, files, commits, events, published,
    baseTip, mergeBase, tipFiles, mergeBaseFiles, headFiles,
  })
  const core = {
    info: () => {},
    warning: (m) => warnings.push(m),
    setFailed: (m) => failed.push(m),
  }
  const context = contextOver ?? {
    repo: { owner: "avuny", repo: "books" },
    payload: { pull_request: { number: 999 } },
  }
  await gate({ context, github, core })
  const check = published.at(-1)
  assert.ok(check, "the gate published no check at all, which is a failure to evaluate rather than a pass")
  return {
    conclusion: check.conclusion,
    title: check.output.title,
    text: check.output.summary || "",
    failed: failed.length > 0,
    warnings,
    published,
  }
}

test("a conflicted head fails, and the message says no workflow ran on it", async () => {
  const out = await run(pull({ mergeable_state: "dirty" }), { comments: [record()] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /conflicted with/)
  assert.match(out.text, /no `pull_request` workflows?|starts no/)
})

test("unknown and behind are not treated as conflicts", async () => {
  for (const state of ["unknown", "behind"]) {
    const out = await run(pull({ mergeable_state: state }), { comments: [record()] })
    assert.equal(out.conclusion, "success", `${state} should not fail the gate`)
    assert.doesNotMatch(out.text, /conflicted with/)
  }
})

test("a clean, reviewed head with green checks passes", async () => {
  const out = await run(pull(), { comments: [record()] })
  assert.equal(out.conclusion, "success")
  assert.match(out.text, /reviewed by avuny-agent-003\[bot\]/)
})

test("a head with no review record fails even when everything else is green", async () => {
  const out = await run(pull())
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /No review record on head/)
})

test("the no-record failure prints the documented review-record shape (#1174)", async () => {
  const out = await run(pull())
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /No review record on head/)
  assert.match(out.text, /Bot-NNN review, #999 at head/)
  assert.match(out.text, /counts only on records posted before 2026-12-18T02:00:00Z \(#1416\)/)
})

test("changes requested on the head fails", async () => {
  const out = await run(pull(), { reviews: [formalReview({ state: "CHANGES_REQUESTED" })] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /Changes requested on head/)
})

test("an unchecked ask in a record blocks the merge and is named", async () => {
  const ask = record({ body: `**Bot-003 review, #999 at head \`${SHORT}\`.**\n\n- [ ] say what the empty state does\n\nReview: approved` })
  const out = await run(pull(), { comments: [ask] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /Unresolved asks/)
  assert.match(out.text, /say what the empty state does/)
})

test("a record on the head that does not approve it fails, and the message says why", async () => {
  const noApproval = record({
    body: `**Bot-003 review, #999 at head \`${SHORT}\`.**\n\nRead the first two files, the rest looked fine.`,
  })
  const out = await run(pull(), { comments: [noApproval] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /A review record exists on head/)
  assert.match(out.text, /none of them approves it/)
})

test("a record naming an older head does not count for the head being merged", async () => {
  const stale = record({ body: `**Bot-003 review, #999 at head \`0badc0de\`.**\n\nReview: approved` })
  const out = await run(pull(), { comments: [stale] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, new RegExp(`No review record on head ${SHORT}`))
  assert.match(out.text, /the review is void/)
})

test("a newer record from the same reviewer supersedes the older one, boxes included", async () => {
  const older = record({
    body: `**Bot-003 review, #999 at head \`${SHORT}\`.**\n\n- [ ] something asked first\n\nReview: approved`,
    created_at: "2026-12-08T09:00:00Z",
  })
  const newer = record({ created_at: "2026-12-08T10:00:00Z" })
  const out = await run(pull(), { comments: [older, newer] })
  assert.equal(out.conclusion, "success")
  assert.doesNotMatch(out.text, /Unresolved asks/)
})

test("a record from a login that is not a reviewing bot App is ignored, and says so", async () => {
  const out = await run(pull(), {
    comments: [record({ user: { login: "avuny" }, body: `**Bot-003 review, #999 at head \`${SHORT}\`.**\n\nReview: approved` })],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /No review record on head/)
  assert.match(out.text, /ignored because their author is not a reviewing bot App/)
})

test("zero check runs is a trigger problem, not a pass", async () => {
  const out = await run(pull(), { comments: [record()], checkRuns: [] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /No check runs on head/)
})

test("a draft is left alone, and not evaluated reads neutral, never success (#1288)", async () => {
  const out = await run(pull({ draft: true }))
  assert.equal(out.conclusion, "neutral")
  assert.match(out.text, /draft/)
})

test("a draft head with skipped browser shards is not a failure (#1377)", async () => {
  const skippedShards = greenChecks.map((check) =>
    check.name.startsWith("Web e2e tests (") ? { ...check, conclusion: "skipped" } : check
  )
  const out = await run(pull({ draft: true }), { checkRuns: skippedShards })
  assert.equal(out.conclusion, "neutral")
  assert.match(out.text, /draft/)
})

test("an unsupported base is named, with the allowed bases, not twelve missing shards (#1377)", async () => {
  const noShards = greenChecks.filter((check) => !check.name.startsWith("Web e2e tests ("))
  const out = await run(pull({ base: { ref: "feature/x" } }), {
    comments: [record()],
    checkRuns: noShards,
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /unsupported base: `feature\/x`/)
  assert.match(out.text, /`dev` or `main`/)
  assert.doesNotMatch(out.text, /no run on this head/)
  assert.doesNotMatch(out.text, /The suite is not complete/)
})

test("an unsupported base still names a failed non-e2e check beside it (#1377)", async () => {
  const noShardsFailedUnit = greenChecks
    .filter((check) => !check.name.startsWith("Web e2e tests ("))
    .map((check) =>
      check.name === "Unit tests" ? { ...check, conclusion: "failure" } : check
    )
  const out = await run(pull({ base: { ref: "feature/x" } }), {
    comments: [record()],
    checkRuns: noShardsFailedUnit,
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /unsupported base: `feature\/x`/)
  assert.match(out.text, /Unit tests - failure/)
  assert.doesNotMatch(out.text, /Web e2e tests \(\d+\/\d+\) - no run on this head/)
})

test("an unsupported base with only waiting e2e entries publishes neutral (#1377, #2231)", async () => {
  const waitingShards = greenChecks.map((check) =>
    check.name.startsWith("Web e2e tests (")
      ? { ...check, status: "in_progress", conclusion: null }
      : check
  )
  const out = await run(pull({ base: { ref: "feature/x" } }), {
    comments: [record()],
    checkRuns: waitingShards,
  })
  assert.equal(out.conclusion, "neutral", out.text)
  assert.equal(out.failed, false)
  assert.doesNotMatch(out.text, /unsupported base/)
})

test("a follow-up re-review in the agent name posted before the cutoff counts as a record (#1288, #1416)", async () => {
  const reReview = record({
    user: { login: "avuny-agent-008[bot]" },
    body: `**avuny-agent-008 — re-review of the new head \`${SHORT}\`, replacing my earlier record.**\n\nReview: approved`,
  })
  const out = await run(pull(), { comments: [reReview] })
  assert.equal(out.conclusion, "success")
  assert.match(out.text, /reviewed by avuny-agent-008\[bot\]/)
})

test("a legacy header below an opening line posted before the cutoff still counts (#1288, #1416)", async () => {
  const buried = record({
    body: `Re-checking after the push.\n\n**Bot-003 review, #999 at head \`${SHORT}\`.**\n\nReview: approved`,
  })
  const out = await run(pull(), { comments: [buried] })
  assert.equal(out.conclusion, "success")
})

test("a lenient header posted at or after the cutoff is a comment, not a record (#1416)", async () => {
  const after = "2026-12-18T02:00:00Z"
  const lenient = [
    `**Bot-003 review record \u2014 \`${SHORT}\`**\n\nReview: approved`,
    `**avuny-agent-003 \u2014 re-review of the new head \`${SHORT}\`.**\n\nReview: approved`,
    `Re-checking after the push.\n\n**Bot-003 review, #999 at head \`${SHORT}\`.**\n\nReview: approved`,
    `**Bot-003 review, #998 at head \`${SHORT}\`.**\n\nReview: approved`,
    `**Bot-003 review, #999 at head \`${SHORT}\`.** extra words\n\nReview: approved`,
  ]
  for (const body of lenient) {
    const out = await run(pull(), { comments: [record({ body, created_at: after })] })
    assert.equal(out.conclusion, "failure", body)
    assert.match(out.text, /No review record on head/)
    assert.match(out.text, /Bot-NNN review, #999 at head/)
  }
})

test("the exact documented header counts whenever it was posted (#1416)", async () => {
  const out = await run(pull(), { comments: [record({ created_at: "2026-12-18T03:00:00Z" })] })
  assert.equal(out.conclusion, "success")
  assert.match(out.text, /reviewed by avuny-agent-003\[bot\]/)
})

test("an agent-name comment that is not a review does not count (#1288)", async () => {
  const status = record({
    user: { login: "avuny-agent-008[bot]" },
    body: `**avuny-agent-008 — status.** Head \`${SHORT}\` is green.\n\nReview: approved`,
  })
  const out = await run(pull(), { comments: [status] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /No review record on head/)
})

test("a quoted record template asking for a review is not itself a record (#1461)", async () => {
  const ask = record({
    user: { login: "avuny-agent-008[bot]" },
    body:
      "The read is there but the approval line is missing. Post it in this shape:\n\n" +
      "```\n" +
      `**Bot-003 review, #999 at head \`${SHORT}\`.**\n\nReview: approved\n` +
      "```",
  })
  const out = await run(pull(), { comments: [ask] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /No review record on head/)
})

test("a record quoted with > lines is not a record (#1461)", async () => {
  const quoted = record({
    body: `> **Bot-003 review, #999 at head \`${SHORT}\`.**\n>\n> Review: approved`,
  })
  const out = await run(pull(), { comments: [quoted] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /No review record on head/)
})

test("the short sha elsewhere in the body does not make a header a record for this head (#1461)", async () => {
  const elsewhere = record({
    body: `**Bot-003 review, #999.**\n\nHead \`${SHORT}\` looked fine in the summary I was sent.\n\nReview: approved`,
  })
  const out = await run(pull(), { comments: [elsewhere] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /No review record on head/)
})

test("a real record still counts when it quotes the template below it (#1461)", async () => {
  const real = record({
    body:
      `**Bot-003 review, #999 at head \`${SHORT}\`.**\n\nReview: approved\n\n` +
      "For the next head, the shape is:\n\n```\n- [ ] an ask in the example, not on this record\n```",
  })
  const out = await run(pull(), { comments: [real] })
  assert.equal(out.conclusion, "success")
  assert.match(out.text, /reviewed by avuny-agent-003\[bot\]/)
})

test("a pull request based on a feature branch that closes an issue fails", async () => {
  const out = await run(pull({ base: { ref: "feature/x" }, body: "Closes #123" }), { comments: [record()] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /not `dev`/)
})

// Rule 0 requires the closing keyword to govern its reference on one line (#1419). These two bodies
// are prose: the first names an issue in the same sentence as the word "fix", the second ends a
// heading in "closes" and starts the next line with a reference. Neither closes anything on GitHub,
// so neither may fail the gate - and if the pattern widens again, one of these goes red first.
test("prose naming a fix and an issue on one line does not fail rule 0 (#1419)", async () => {
  const out = await run(
    pull({
      base: { ref: "feature/x" },
      body:
        "It is the smallest test-only fix, on its own isolated branch, and #1397's approved head " +
        "does not change.",
    }),
    { comments: [record()] }
  )
  assert.equal(out.conclusion, "success", out.text)
  assert.doesNotMatch(out.text, /not `dev`/)
})

test("a heading ending in `closes` with the reference on the next line does not fail rule 0 (#1722)", async () => {
  const out = await run(
    pull({
      base: { ref: "feature/x" },
      body: "## The gap this closes\n#1696 taught the server that a stored batch is not a row.",
    }),
    { comments: [record()] }
  )
  assert.equal(out.conclusion, "success", out.text)
  assert.doesNotMatch(out.text, /not `dev`/)
})

test("a head missing a required check fails, and the message names it", async () => {
  const out = await run(pull(), {
    comments: [record()],
    checkRuns: withCheck(e2eCheck(3), null),
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /The suite is not complete on head/)
  assert.ok(out.text.includes(`${e2eCheck(3)} - no run on this head`), out.text)
})

// #1605: the shard count is a change a head can carry. A head that renames the Web e2e shards
// (ten to twelve, or a head cut before that merge once twelve is required) produces only the
// other set's names, so the gate accepts either complete set. Partial and mixed sets fail.
const ALT_E2E_SHARDS = E2E_SHARDS === 10 ? 12 : 10
const altE2eCheck = (n) => `Web e2e tests (${n}/${ALT_E2E_SHARDS})`
const withoutE2e = greenChecks.filter((check) => !check.name.startsWith("Web e2e tests ("))
const altE2eChecks = (count = ALT_E2E_SHARDS) =>
  Array.from({ length: count }, (_, i) => ({
    name: altE2eCheck(i + 1),
    status: "completed",
    conclusion: "success",
    app: ACTIONS_APP,
  }))

test("a complete alternative Web e2e shard set passes in place of the required set (#1605)", async () => {
  const out = await run(pull(), {
    comments: [record()],
    checkRuns: [...withoutE2e, ...altE2eChecks()],
  })
  assert.equal(out.conclusion, "success", out.text)
  assert.match(
    out.text,
    new RegExp(`complete ${ALT_E2E_SHARDS}-shard set accepted in place of the required ${E2E_SHARDS}-shard set`)
  )
})

test("a partial alternative Web e2e shard set fails, and names the missing shard (#1605)", async () => {
  const out = await run(pull(), {
    comments: [record()],
    checkRuns: [...withoutE2e, ...altE2eChecks(ALT_E2E_SHARDS - 1)],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /The suite is not complete on head/)
  assert.ok(out.text.includes(`${altE2eCheck(ALT_E2E_SHARDS)} - no run on this head`), out.text)
})

test("a failed shard in the alternative set fails (#1605)", async () => {
  const checks = altE2eChecks()
  checks[2] = { ...checks[2], conclusion: "failure" }
  const out = await run(pull(), { comments: [record()], checkRuns: [...withoutE2e, ...checks] })
  assert.equal(out.conclusion, "failure")
  assert.ok(out.text.includes(`${altE2eCheck(3)} - failure`), out.text)
})

test("a mixed Web e2e shard set, neither complete, fails (#1605)", async () => {
  const mixed = [
    ...greenChecks.filter((check) => check.name === e2eCheck(1) || check.name === e2eCheck(2)),
    ...altE2eChecks(ALT_E2E_SHARDS - 1),
  ]
  const out = await run(pull(), { comments: [record()], checkRuns: [...withoutE2e, ...mixed] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /The suite is not complete on head/)
})

test("a complete alternative set does not excuse a required shard that ran and failed (#1605)", async () => {
  const out = await run(pull(), {
    comments: [record()],
    checkRuns: [
      ...withoutE2e,
      { name: e2eCheck(1), status: "completed", conclusion: "failure", app: ACTIONS_APP },
      ...altE2eChecks(),
    ],
  })
  assert.equal(out.conclusion, "failure")
  assert.ok(out.text.includes(`${e2eCheck(1)} - failure`), out.text)
})

test("a job whose only run was cancelled fails, and says so rather than calling it absent", async () => {
  const out = await run(pull(), {
    comments: [record()],
    checkRuns: withCheck("API integration tests (2/4)", { conclusion: "cancelled" }),
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /API integration tests \(2\/4\) - cancelled, no successful run on this head/)
})

test("a success followed by a cancelled re-run keeps its success", async () => {
  const out = await run(pull(), {
    comments: [record()],
    checkRuns: [
      ...greenChecks,
      { name: e2eCheck(1), status: "completed", conclusion: "cancelled", app: ACTIONS_APP, started_at: "2026-12-11T10:00:00Z" },
    ],
  })
  assert.equal(out.conclusion, "success", "a cancellation must not void an earlier success on the same sha")
})

test("a success followed by a failed re-run fails on the newer run", async () => {
  const out = await run(pull(), {
    comments: [record()],
    checkRuns: [
      ...greenChecks,
      { name: "Unit tests", status: "completed", conclusion: "failure", app: ACTIONS_APP, started_at: "2026-12-11T10:00:00Z" },
    ],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /Unit tests - failure/)
})

test("a docs tier may skip the tier-gated jobs, and the gate reads the tier from the Change tier job", async () => {
  const docsTier = greenChecks.map((check) =>
    check.name === "Change tier" ? { ...check, output: { summary: "tier: docs" } } : check
  )
  const skipped = REQUIRED.filter((check) => check.tierGated).map((check) => ({
    name: check.name,
    status: "completed",
    conclusion: "skipped",
    app: ACTIONS_APP,
  }))
  const kept = docsTier.filter((check) => !REQUIRED.some((r) => r.tierGated && r.name === check.name))
  const out = await run(pull(), { comments: [record()], checkRuns: [...kept, ...skipped] })
  assert.equal(out.conclusion, "success")
  assert.match(out.text, /docs tier: yes \(from the Change tier job\)/)
})

test("a code head may not skip the tier-gated jobs", async () => {
  const skipped = REQUIRED.filter((check) => check.tierGated).map((check) => ({
    name: check.name,
    status: "completed",
    conclusion: "skipped",
    app: ACTIONS_APP,
  }))
  const kept = greenChecks.filter((check) => !REQUIRED.some((r) => r.tierGated && r.name === check.name))
  const out = await run(pull(), { comments: [record()], checkRuns: [...kept, ...skipped] })
  assert.equal(out.conclusion, "failure")
  assert.ok(out.text.includes(`${e2eCheck(1)} - skipped`), out.text)
})

test("queued jobs are told to wait, and missing or cancelled ones are told to dispatch", async () => {
  const waiting = await run(pull(), {
    comments: [record()],
    checkRuns: withCheck(e2eCheck(2), { status: "in_progress", conclusion: null }),
  })
  // #2231: a suite that is still running is not a failed suite. The row is neutral, says so in its
  // title, and does not fail the job - a red here trained readers to ignore red.
  assert.equal(waiting.conclusion, "neutral", waiting.text)
  assert.match(waiting.title, /still running, not yet evaluated/)
  assert.equal(waiting.failed, false, "a suite that has not finished must not fail the gate job")
  assert.match(waiting.text, /wait for the run to finish and re-run the gate/)
  assert.doesNotMatch(waiting.text, /Dispatch the workflow again/)

  const broken = await run(pull(), {
    comments: [record()],
    checkRuns: withCheck(e2eCheck(2), null),
  })
  assert.equal(broken.conclusion, "failure")
  assert.match(broken.text, /Dispatch the workflow again/)
})

test("a job absent while Change tier is still queued is waiting, not broken (#2231)", async () => {
  // The worst shape of the artefact: the tier job has not run, so every tier-gated job has no run
  // at all and the row lists a dozen jobs as missing. Nothing is wrong with the head.
  const tierQueued = [
    { name: "Change tier", status: "queued", conclusion: null, app: ACTIONS_APP },
    // Everything the tier gates is absent, which is what a queued tier produces; the jobs that
    // are not tier-gated have run and passed, and Change tier is supplied queued above.
    ...greenChecks.filter(
      (check) =>
        check.name !== "Change tier" &&
        !REQUIRED.some((r) => r.tierGated && r.name === check.name)
    ),
  ]
  const out = await run(pull(), { comments: [record()], checkRuns: tierQueued })
  assert.equal(out.conclusion, "neutral", out.text)
  assert.match(out.text, /not started \(waiting for Change tier\)/)
  assert.doesNotMatch(out.text, /no run on this head/)
  assert.match(out.text, /wait for the run to finish and re-run the gate/)
  assert.equal(out.failed, false)
})

test("a job absent after Change tier succeeded is still a failure (#2231 does not weaken it)", async () => {
  const out = await run(pull(), {
    comments: [record()],
    checkRuns: withCheck(e2eCheck(2), null),
  })
  assert.equal(out.conclusion, "failure", out.text)
  assert.ok(out.text.includes(`${e2eCheck(2)} - no run on this head`), out.text)
  assert.doesNotMatch(out.text, /waiting for Change tier/)
})

test("a real failure beside a still-running suite still publishes as a failure (#2231)", async () => {
  // The neutral path must never swallow a genuine problem: a missing record keeps the row red even
  // when every job that is absent is only waiting.
  const tierQueued = [
    { name: "Change tier", status: "queued", conclusion: null, app: ACTIONS_APP },
    // Everything the tier gates is absent, which is what a queued tier produces; the jobs that
    // are not tier-gated have run and passed, and Change tier is supplied queued above.
    ...greenChecks.filter(
      (check) =>
        check.name !== "Change tier" &&
        !REQUIRED.some((r) => r.tierGated && r.name === check.name)
    ),
  ]
  const out = await run(pull(), { checkRuns: tierQueued })
  assert.equal(out.conclusion, "failure", out.text)
  assert.match(out.text, /No review record on head/)
  assert.equal(out.failed, true)
})

test("a docs-tier head satisfies the matrix names with the skipped template runs GitHub publishes", async () => {
  // A skipped job never expands its matrix, so GitHub publishes ONE check under the raw template
  // name instead of one per shard. That is the shape of every docs-only head, and looking the
  // expanded names up exactly would deadlock them.
  const docsChecks = [
    { name: "Change tier", status: "completed", conclusion: "success", app: ACTIONS_APP, output: { summary: "tier: docs" } },
    { name: "Unit tests", status: "completed", conclusion: "success", app: ACTIONS_APP },
    { name: "Typecheck & build", status: "completed", conclusion: "success", app: ACTIONS_APP },
    // Not tier-gated: the test images are mirrored before anything else runs, on every head (#1751).
    { name: "Mirror the test images", status: "completed", conclusion: "success", app: ACTIONS_APP },
    ...REQUIRED.filter((check) => check.tierGated).map((check) => ({
      name: check.template,
      status: "completed",
      conclusion: "skipped",
      app: ACTIONS_APP,
    })),
  ]
  const out = await run(pull(), { comments: [record()], checkRuns: docsChecks })
  assert.equal(out.conclusion, "success", "a docs-only head must be able to pass the gate")
  assert.match(out.text, /docs tier: yes/)
})

test("the template runs do not excuse a full tier", async () => {
  const fullTier = [
    { name: "Change tier", status: "completed", conclusion: "success", app: ACTIONS_APP, output: { summary: "tier: full" } },
    { name: "Unit tests", status: "completed", conclusion: "success", app: ACTIONS_APP },
    { name: "Typecheck & build", status: "completed", conclusion: "success", app: ACTIONS_APP },
    ...REQUIRED.filter((check) => check.tierGated).map((check) => ({
      name: check.template,
      status: "completed",
      conclusion: "skipped",
      app: ACTIONS_APP,
    })),
  ]
  const out = await run(pull(), { comments: [record()], checkRuns: fullTier })
  assert.equal(out.conclusion, "failure", "skipped matrix jobs are only acceptable on a docs tier")
})

test("a draft tier does not excuse skipped jobs on a ready head", async () => {
  // #1605: a draft runs the affected tier and publishes `tier: draft`. If the gate evaluates
  // in the window after undrafting but before the ready run's Change tier check lands, that
  // draft tier is the newest one on the head. It must read as not-docs, or a code head would
  // pass on the jobs its draft run skipped.
  const draftTier = [
    { name: "Change tier", status: "completed", conclusion: "success", app: ACTIONS_APP, output: { summary: "tier: draft\nintegration: subset\nbrowser suite: off" } },
    { name: "Unit tests", status: "completed", conclusion: "success", app: ACTIONS_APP },
    { name: "Typecheck & build", status: "completed", conclusion: "success", app: ACTIONS_APP },
    ...REQUIRED.filter((check) => check.tierGated).map((check) => ({
      name: check.template,
      status: "completed",
      conclusion: "skipped",
      app: ACTIONS_APP,
    })),
  ]
  const out = await run(pull(), { comments: [record()], checkRuns: draftTier })
  assert.equal(out.conclusion, "failure", "a draft tier is iteration evidence, not merge evidence")
  assert.match(out.published.at(-1).output.text, /docs tier: no \(from the Change tier job\)/)
})

test("only a comment carrying a review-record header wakes the gate", () => {
  // #1605: the job condition is the filter, so it is asserted on the workflow text. A fleet
  // status comment must not start an evaluation; a record header in either house shape must.
  const yaml = fs.readFileSync(WORKFLOW, "utf8")
  assert.match(yaml, /contains\(github\.event\.comment\.body, '\*\*Bot-'\)/)
  assert.match(yaml, /contains\(github\.event\.comment\.body, '\*\*avuny-agent-'\)/)
  assert.match(yaml, /contains\(github\.event\.comment\.body, 'review'\)/)
  assert.match(yaml, /github\.event\.label\.name == 'identity-exception'/)
})

test("a check published by another app does not satisfy the gate, even with the right name", async () => {
  const impostor = greenChecks.map((check) =>
    check.name === "Unit tests" ? { ...check, app: { id: 99999, slug: "someone-else" } } : check
  )
  const out = await run(pull(), { comments: [record()], checkRuns: impostor })
  assert.equal(out.conclusion, "failure", "a check name is not evidence without the producer")
  assert.match(out.text, /Unit tests - no run on this head/)
})

test("no required-check list in the environment fails rather than passing everything", async () => {
  const saved = process.env.REQUIRED_CHECKS
  delete process.env.REQUIRED_CHECKS
  try {
    const out = await run(pull(), { comments: [record()] })
    assert.equal(out.conclusion, "failure")
    assert.match(out.text, /No required-check list was provided/)
  } finally {
    process.env.REQUIRED_CHECKS = saved
  }
})

test("the stub throws on a paginate target it does not recognise, rather than returning empty", async () => {
  const github = client()
  await assert.rejects(() => github.paginate("github.rest.pulls.listReviews", {}), /does not recognise/)
})

test("the workflow stub stays dispatchable and loads the gate from the base checkout (#1605)", () => {
  const yaml = fs.readFileSync(WORKFLOW, "utf8")
  const lines = yaml.split("\n")
  const start = lines.findIndex((line) => /^\s*script:\s*\|/.test(line))
  assert.notEqual(start, -1, "no `script: |` block in merge-gate.yml: the gate's shape changed")
  const indent = lines[start].match(/^\s*/)[0].length
  const body = []
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]
    if (line.trim() === "") continue
    if (line.match(/^\s*/)[0].length <= indent) break
    body.push(line.slice(indent + 2))
  }
  const stub = body.join("\n")
  // Inline, the gate script exceeded GitHub's 21,000-character expression limit and
  // dispatching the workflow from `dev` failed to parse (HTTP 422), which left #2076
  // blocked on a gate no ref could clear. The stub must stay far under that limit.
  assert.ok(
    stub.length < 21000,
    `the inline gate script is ${stub.length} characters, over GitHub's 21,000 limit: ` +
      "the workflow will not dispatch. Keep the evaluation in merge-gate.cjs."
  )
  assert.match(
    stub,
    /require\(`\$\{root\}\/\.github\/scripts\/merge-gate\.cjs`\)/,
    "the stub must load the gate from the base-branch checkout, never inline it again"
  )
})

// ---------------------------------------------------------------------------------------------
// Commit authorship (#1203). The rule is the gate half of the owner's policy on #884: a bot's
// commits carry its own App identity, and a commit authored as the shared account publishes the
// owner's personal email on a public repository and names no bot.

test("a head whose commits carry the bot identity passes (#1203)", async () => {
  const out = await run(pull(), { comments: [record()] })
  assert.equal(out.conclusion, "success")
  assert.match(out.text, /commit identity: 1 commit\(s\) authored and committed as the bot App/)
})

test("a commit authored as the shared account fails, names the sha, and prints no address (#1203)", async () => {
  const shared = botCommit({
    sha: "badc0ffee0ddf00d11223344",
    commit: { author: { name: "avuny", email: "khaled.personal@example.com" } },
  })
  const out = await run(pull(), { comments: [record()], commits: [shared] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /field\(s\) across 1 commit\(s\) on this head are not `avuny-agent-001\[bot\]`/)
  assert.match(out.text, /badc0ffe/)
  assert.match(out.text, /author avuny/)
  assert.doesNotMatch(out.text, /khaled\.personal@example\.com/)
})

test("an author name that is itself an address is withheld, not printed (#1203)", async () => {
  const shared = botCommit({ commit: { author: { name: "khaled.personal@example.com", email: "khaled.personal@example.com" } } })
  const out = await run(pull(), { comments: [record()], commits: [shared] })
  assert.equal(out.conclusion, "failure")
  assert.doesNotMatch(out.text, /khaled\.personal@example\.com/)
  assert.match(out.text, /withheld/)
})

test("a commit authored as a different bot number fails (#1203)", async () => {
  const other = botCommit({
    commit: { author: { name: "avuny-agent-004[bot]", email: "6086095+avuny-agent-004[bot]@users.noreply.github.com" } },
  })
  const out = await run(pull(), { comments: [record()], commits: [other] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /author avuny-agent-004\[bot\]/)
})

test("the right name with a wrong address still fails (#1203)", async () => {
  const wrongEmail = botCommit({ commit: { author: { name: AUTHOR, email: "khaled.personal@example.com" } } })
  const out = await run(pull(), { comments: [record()], commits: [wrongEmail] })
  assert.equal(out.conclusion, "failure")
  assert.doesNotMatch(out.text, /khaled\.personal@example\.com/)
})

/** The coordinator applying an exception label, as the timeline records it. */
const labelled = (name, actor = "avuny-agent-001[bot]") => ({
  event: "labeled",
  label: { name },
  actor: { login: actor },
  created_at: "2026-12-11T20:00:00Z",
})
const sharedCommit = (sha) =>
  botCommit({ sha, commit: { author: { name: "avuny", email: "khaled.personal@example.com" } } })

test("a `local` label applied by the coordinator passes the head and still reports the sha (#1203)", async () => {
  const out = await run(pull({ labels: [{ name: "local" }] }), {
    comments: [record()],
    commits: [sharedCommit("0123456789abcdef")],
    events: [labelled("local")],
  })
  assert.equal(out.conclusion, "success")
  assert.match(out.text, /passed by the `local` label, applied by `avuny-agent-001\[bot\]`/)
  assert.match(out.text, /01234567/)
})

test("an `identity-exception` label applied by the coordinator passes and reports the sha (#1203)", async () => {
  const out = await run(pull({ labels: [{ name: "identity-exception" }] }), {
    comments: [record()],
    commits: [sharedCommit("fedcba9876543210")],
    events: [labelled("identity-exception")],
  })
  assert.equal(out.conclusion, "success")
  assert.match(out.text, /passed by the `identity-exception` label/)
  assert.match(out.text, /fedcba98/)
})

test("a `local` label applied by the owner's own account passes the head (#1420)", async () => {
  const out = await run(pull({ labels: [{ name: "local" }] }), {
    comments: [record()],
    commits: [sharedCommit("abcdef0123456789")],
    events: [labelled("local", "avuny")],
  })
  assert.equal(out.conclusion, "success", out.text)
  assert.match(out.text, /passed by the `local` label, applied by `avuny`/)
  assert.match(out.text, /abcdef01/)
})

test("an `identity-exception` label applied by the owner's own account still fails (#1420)", async () => {
  const out = await run(pull({ labels: [{ name: "identity-exception" }] }), {
    comments: [record()],
    commits: [sharedCommit("0123456789abcdef")],
    events: [labelled("identity-exception", "avuny")],
  })
  assert.equal(out.conclusion, "failure", "identity-exception stays coordinator-only")
  assert.match(out.text, /applied by `avuny`/)
  assert.match(out.text, /coordinator alone/)
})

test("an exception label applied by anyone else does not excuse the head (#1203)", async () => {
  const out = await run(pull({ labels: [{ name: "identity-exception" }] }), {
    comments: [record()],
    commits: [sharedCommit("0123456789abcdef")],
    events: [labelled("identity-exception", "avuny-agent-003[bot]")],
  })
  assert.equal(out.conclusion, "failure", "a bot must not be able to label its own exception")
  assert.match(out.text, /it was applied by `avuny-agent-003\[bot\]`/)
})

test("an exception label with no attribution in the timeline fails closed (#1203)", async () => {
  const out = await run(pull({ labels: [{ name: "local" }] }), {
    comments: [record()],
    commits: [sharedCommit("0123456789abcdef")],
    events: [],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /an actor the timeline does not name/)
})

test("a clean head with an exception label is not held up by the label (#1203)", async () => {
  const out = await run(pull({ labels: [{ name: "local" }] }), { comments: [record()] })
  assert.equal(out.conclusion, "success")
  assert.match(out.text, /authored and committed as the bot App/)
})

test("a commit whose author is right and whose committer is not fails (#1203)", async () => {
  const commit = botCommit({
    sha: "3dd76237aabbccdd",
    commit: { author: { ...BOT }, committer: { name: "avuny", email: "khaled.personal@example.com" } },
  })
  const out = await run(pull(), { comments: [record()], commits: [commit] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /`3dd76237` - committer avuny/)
  assert.doesNotMatch(out.text, /khaled\.personal@example\.com/)
})

test("a pull request opened by the shared account fails without a label (#1203)", async () => {
  const out = await run(pull({ user: { login: "avuny" } }), { comments: [record()] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /not a fleet bot App/)
  assert.match(out.text, /`local` label/)
})

test("an agent label that disagrees with the App that opened the pull request fails (#1203)", async () => {
  const out = await run(pull({ labels: [{ name: "agent:avuny-agent-004" }] }), { comments: [record()] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /have to agree/)
})

test("two agent labels fail as ambiguous rather than picking one (#1203)", async () => {
  const out = await run(pull({ labels: [{ name: "agent:avuny-agent-001" }, { name: "agent:avuny-agent-002" }] }), {
    comments: [record()],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /agent labels/)
})

test("an unreadable commit list is a failure to evaluate, not a pass (#1203)", async () => {
  const out = await run(pull(), { comments: [record()], commits: [] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /No commits could be read/)
})

/**
 * #1413: a run's own check attaches to the ref the run belongs to, and that ref is not always the
 * pull request - a dispatch lands on the dispatch ref, and an evaluation of a head that is still
 * mid-flight lands on whatever `dev` is at that moment. Either way a red `Gate evaluation` appeared on
 * `dev` for a verdict about a pull request (#1506 was tonight's example of the dispatch shape). The
 * job's name carries the pull request on every event now. A dispatch takes its workflow file from
 * the dispatch ref, so the script warns when that ref is not the pull request's base branch: the
 * head's copy is stale the moment a gate cure lands on the base (#2076). What the check that
 * counts does is unchanged: it is published on the head sha.
 */
const dispatchContext = (ref) => ({
  repo: { owner: "avuny", repo: "books" },
  eventName: "workflow_dispatch",
  ref,
  payload: { inputs: { pr: "999" } },
})
const BRANCH = "bot-004/some-branch"

test("a dispatch from the base branch publishes the check on the head, with no warning (#1605)", async () => {
  const out = await run(pull({ head: { sha: HEAD, ref: BRANCH } }), {
    comments: [record()],
    context: dispatchContext("refs/heads/dev"),
  })
  const check = out.published.at(-1)
  assert.equal(check.head_sha, HEAD, "the check that counts is published on the head, never on the dispatch ref")
  assert.equal(check.name, "Merge gate")
  assert.equal(out.conclusion, "success")
  assert.deepEqual(out.warnings, [], "no warning when the dispatch ref is the base branch")
})

test("a dispatch from the pull request's own branch warns that the workflow file is the head's (#1605)", async () => {
  const out = await run(pull({ head: { sha: HEAD, ref: BRANCH } }), {
    comments: [record()],
    context: dispatchContext(`refs/heads/${BRANCH}`),
  })
  assert.equal(out.warnings.length, 1, "the dispatch-ref warning should fire once:\n" + out.warnings.join("\n"))
  assert.match(out.warnings[0], /refs\/heads\/dev/)
  assert.match(out.warnings[0], /--ref dev/)
})

test("a dispatched gate row on the head is not evidence that CI ran there (#1413)", async () => {
  const out = await run(pull(), {
    comments: [record()],
    checkRuns: [
      { name: "Gate evaluation (PR #999)", status: "completed", conclusion: "failure", app: ACTIONS_APP },
    ],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /No check runs on head/, "this workflow's own row is not CI evidence")
})

test("the gate job's name names the pull request, so a row cannot read as a verdict on dev (#1413)", () => {
  const yaml = fs.readFileSync(WORKFLOW, "utf8")
  // The scalar is quoted, because a bare space-then-hash inside it starts a YAML comment and the
  // expression never closes. The quote is optional here so that quoting it again is not a failure.
  const jobName = yaml.split("\n").find((line) => /^\s*name:\s*"?Gate evaluation/.test(line))
  assert.ok(
    jobName,
    "no job named Gate evaluation in merge-gate.yml: the shape changed and this test can no longer check it"
  )
  assert.match(jobName, /PR #\$\{\{/, "a row has to name the pull request it evaluates")
  assert.doesNotMatch(
    jobName,
    /workflow_dispatch/,
    "the name must not be conditional on the event: a pull_request evaluation of a mid-flight head " +
      "lands on dev just the same, and a dispatch-only fix misses it (#1413)"
  )
})

// The policy ref is the pull request's BASE branch on every event, and it is resolved rather than
// guessed from `github.ref_name` (#1664). A comment or review event carries no pull request payload,
// and `github.ref_name` there is the default branch - which on 2026-12-17 was `main` at v0.8.0 with
// six e2e shards while `dev` ran ten. Every comment-triggered evaluation then demanded
// `Web e2e tests (1/6)`..`(6/6)` from heads that could only produce `(1/10)`..`(10/10)`, and no head
// cut from `dev` could pass one (#1574, #1573, #1528). The ref is checked out from a resolved step so
// that the default branch can never stand in for a base branch again.
test("the policy ref is the pull request's base branch, never the default branch", () => {
  const yaml = fs.readFileSync(WORKFLOW, "utf8")

  assert.match(
    yaml,
    /- uses: actions\/checkout@v4\n\s+with:\n\s+ref: \$\{\{ steps\.policy\.outputs\.ref \}\}/,
    "checkout must be pinned to the resolved policy ref",
  )
  assert.doesNotMatch(
    yaml,
    /ref: \$\{\{ github\.event\.pull_request\.base\.ref \|\| github\.ref_name \}\}/,
    "the default branch must not stand in for the pull request's base branch",
  )
  // The resolver takes the base from the payload where the event carries one...
  assert.match(yaml, /BASE: \$\{\{ github\.event\.pull_request\.base\.ref \}\}/)
  // ...and asks the API where it does not, which is the comment and review paths.
  assert.match(yaml, /gh api "repos\/\$\{\{ github\.repository \}\}\/pulls\/\$\{PR\}" --jq \.base\.ref/)
})

// --- sensitive classes need two records (#2109) -------------------------------------------
//
// The owner ruled on 2026-12-24 that pricing and plan edits are sensitive alongside payments,
// entitlements, money columns and migrations. These cases hold the gate to that: one record is
// enough for an ordinary head, two are not enough to skip for a sensitive one, and the failure
// names the class and the file that matched so the presser learns it from the row.

const secondRecord = (login = "avuny-agent-007[bot]", n = "007") => ({
  user: { login },
  body: `**Bot-${n} review, #999 at head \`${SHORT}\`.**\n\nReview: approved`,
  created_at: "2026-12-08T09:05:00Z",
})

const PRICE_FILE = [
  {
    filename: "apps/platform-web/src/features/plans/plans.tsx",
    patch: "+  const priceMinor = 4999\n-  const priceMinor = 3999",
  },
]

test("an ordinary head still needs only one record", async () => {
  const out = await run(pull(), { comments: [record()] })
  assert.equal(out.conclusion, "success")
  assert.doesNotMatch(out.text, /sensitive class/)
})

test("a pricing change with one record fails, and says which class and file", async () => {
  const out = await run(pull(), { comments: [record()], files: PRICE_FILE })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /needs \*\*two\*\* review records/)
  assert.match(out.text, /pricing and plan edits/)
  assert.match(out.text, /plans\.tsx/)
})

test("a pricing change with two records from different Apps passes", async () => {
  const out = await run(pull(), { comments: [record(), secondRecord()], files: PRICE_FILE })
  assert.equal(out.conclusion, "success")
  assert.match(
    out.text,
    /sensitive class of change \([^)]*pricing and plan edits[^)]*\): 2 records required/
  )
})

test("a migration with one record fails even though its path says nothing about money", async () => {
  const out = await run(pull(), {
    comments: [record()],
    files: [{ filename: "packages/db/drizzle/0138_operational_branches.sql" }],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /migrations/)
  assert.match(out.text, /0138_operational_branches\.sql/)
})

test("a money column is classified from the change, not from the directory", async () => {
  const out = await run(pull(), {
    comments: [record()],
    files: [
      {
        filename: "packages/db/src/schema/catalog/items.ts",
        patch: '+  priceMinor: integer("price_minor"),',
      },
    ],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /money columns/)
})

test("a payment path is classified by where it lives", async () => {
  const out = await run(pull(), {
    comments: [record()],
    files: [{ filename: "apps/server/src/api/modules/payment-gateway/stripe.ts", patch: "+ x" }],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /payments/)
})

test("a docs-only head that mentions a price is not sensitive", async () => {
  const out = await run(pull(), {
    comments: [record()],
    files: [{ filename: "docs/PRICING.md", patch: "+ the price is 5 per seat" }],
  })
  assert.equal(out.conclusion, "success")
  assert.doesNotMatch(out.text, /sensitive class/)
})

test("a sensitive head with no record at all reports the class, not the generic message", async () => {
  const out = await run(pull(), { comments: [], files: PRICE_FILE })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /has 0/)
  assert.match(out.text, /pricing and plan edits/)
})

test("a change to the gate's own policy is sensitive", async () => {
  const out = await run(pull(), {
    comments: [record()],
    files: [{ filename: ".github/scripts/merge-gate.cjs", patch: "+ // rule" }],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /gate and CI policy/)
})

test("a change to the classifier itself is sensitive, because it is a change to the gate", async () => {
  const out = await run(pull(), {
    comments: [record()],
    files: [{ filename: ".github/scripts/sensitive-change-classes.cjs", patch: "+ // class" }],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /gate and CI policy/)
})

test("#2096's shape - minor units in server code - is sensitive with no schema path", async () => {
  const out = await run(pull(), {
    comments: [record()],
    files: [
      {
        filename: "apps/server/src/api/modules/item/item-opening-stock.rules.ts",
        patch:
          "+  const minor = Math.round(qty * price * 10 ** currencyMinorUnitExponent(currency))",
      },
    ],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /money arithmetic/)
})

test("a test-only assertion edit is not money arithmetic", async () => {
  const out = await run(pull(), {
    comments: [record()],
    files: [
      {
        filename: "apps/server/src/api/modules/item/item-opening-stock-value.int.test.ts",
        patch: "+  expect(stored.remainingValueMinor).toBe(9000)",
      },
    ],
  })
  assert.equal(out.conclusion, "success")
})

test("a bare amount column is a money column, not only the _minor spellings", async () => {
  const out = await run(pull(), {
    comments: [record()],
    files: [
      { filename: "packages/db/src/schema/catalog/charges.ts", patch: '+  amount: integer("amount"),' },
    ],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /money columns/)
})

// --- tax is a class because #2118 got through without one --------------------------------
//
// #2118 (the platform admin's organization tax section) merged at c508f617 one class outside the
// rule: a tax rate is neither a minor-unit identifier nor a schema column, so nothing caught it and
// two seats recorded it out of habit rather than because the gate asked. These cases hold the new
// class to both halves - the display path and the write path - and to the same test-file exemption
// money arithmetic has.

// The regression case is #2118's real file list, not a line that resembles it. The first version of
// this class passed a synthetic `+ const taxRate = input.taxRate` and still classified the real PR as
// insensitive, because its path segment is `platform-tax-module` and its identifiers are compounds
// (`usePlatformListTaxCodes`). These are the six files from `GET /pulls/2118/files` with the lines
// the diff actually added, trimmed to a few per file.
const TAX_2118_FILES = [
  {
    filename: "apps/platform-web/src/features/platform-organization-module/organization-detail.tsx",
    patch: '+import { OrganizationTaxSection } from "../platform-tax-module"\n+      <OrganizationTaxSection orgId={orgId} />',
  },
  {
    filename: "apps/platform-web/src/features/platform-tax-module/index.ts",
    patch: '+export { OrganizationTaxSection } from "./organization-tax-section"',
  },
  {
    filename: "apps/platform-web/src/features/platform-tax-module/organization-tax-section.test.tsx",
    patch:
      '+// The organisation tax section (#1266, slice S1).\n+import { QueryClient, QueryClientProvider } from "@tanstack/react-query"',
  },
  {
    filename: "apps/platform-web/src/features/platform-tax-module/organization-tax-section.tsx",
    patch:
      '+import { usePlatformListTaxCodes, usePlatformListTaxRates } from "@/api"\n+import { useCurrentAdmin } from "../platform-auth-module"',
  },
  {
    filename: "packages/contracts/src/platform-admin/locales/ar.json",
    patch: '+    "tax": {\n+      "title": "رموز الضريبة وأسعارها",',
  },
  {
    filename: "packages/contracts/src/platform-admin/locales/en.json",
    patch: '+      "title": "Tax codes and rates",\n+      "rateCount": "{count} rate rows",',
  },
]

test("#2118's real file list is sensitive, which is why this class exists", async () => {
  const out = await run(pull(), { comments: [record()], files: TAX_2118_FILES })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /\btax\b/)
})

test("the #2118 tax test file alone is not sensitive, same as money arithmetic", async () => {
  const out = await run(pull(), {
    comments: [record()],
    files: [TAX_2118_FILES[2]],
  })
  assert.equal(out.conclusion, "success")
})

test("a tax path with no patch is sensitive on the path alone", async () => {
  // #2118's segment is `platform-tax-module`, which does not start with "tax": the first path rule
  // required that, so the whole PR matched nothing.
  const out = await run(pull(), {
    comments: [record()],
    files: [
      {
        filename:
          "apps/platform-web/src/features/platform-tax-module/organization-tax-section.tsx",
      },
    ],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /\btax\b/)
})

test("a taxonomy file is not a tax change", async () => {
  const out = await run(pull(), {
    comments: [record()],
    files: [{ filename: "apps/web/src/taxonomy/labels.ts", patch: "+const label = category.name" }],
  })
  assert.equal(out.conclusion, "success")
})

test("the compound and constant shapes #2118 contained are caught outside a tax path", async () => {
  for (const patch of [
    '+import { usePlatformListTaxCodes, usePlatformListTaxRates } from "@/api"',
    '+const TAX_READ_PERMISSION = "read:platform-tax"',
    "+  const label = defaultTaxRate",
    "+  organizations.tax.title",
  ]) {
    const out = await run(pull(), {
      comments: [record()],
      files: [{ filename: "apps/web/src/components/rates-table.tsx", patch }],
    })
    assert.equal(out.conclusion, "failure", `not caught: ${patch}`)
    assert.match(out.text, /\btax\b/)
  }
})

test("retiring a rate moves money too, so delete and remove are write verbs", async () => {
  for (const patch of [
    "+  await repo.deleteTaxRate(id)",
    "+  await repo.deleteTaxCode(id)",
    "+  await repo.removeTaxRate(id)",
  ]) {
    const out = await run(pull(), {
      comments: [record()],
      files: [{ filename: "apps/server/src/api/modules/billing/rates.service.ts", patch }],
    })
    assert.equal(out.conclusion, "failure", `not caught: ${patch}`)
  }
})

test("a tax rate changed in a service is caught by the write verb, not only by a component", async () => {
  const out = await run(pull(), {
    comments: [record()],
    files: [
      {
        filename: "apps/server/src/api/modules/billing/rates.service.ts",
        patch: "+  await repo.updateTaxRate(id, input.rate)",
      },
    ],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /\btax\b/)
})

test("a tax test-only edit is not sensitive, same as money arithmetic", async () => {
  const out = await run(pull(), {
    comments: [record()],
    files: [
      {
        filename: "apps/server/src/api/modules/party/party.test.ts",
        patch: "+  expect(taxRate.percent).toBe(14)",
      },
    ],
  })
  assert.equal(out.conclusion, "success")
})

test("an ordinary head with no tax in it is still one record", async () => {
  const out = await run(pull(), {
    comments: [record()],
    files: [{ filename: "apps/web/src/components/button.tsx", patch: "+ red" }],
  })
  assert.equal(out.conclusion, "success")
  assert.doesNotMatch(out.text, /sensitive class/)
})

// --- a record's sha is a prefix, not a spelling test (#2126) ------------------------------
//
// #2120's second record named the full 40-character head. The gate wanted exactly eight and
// discarded it without a word, so a gate-and-CI policy head read "may merge" on one record while
// two reviewers had approved it. A longer sha is a more precise answer, and the only thing worth
// refusing is a prefix that could mean another commit.

const fullSha = (over = {}) => ({
  user: { login: "avuny-agent-003[bot]" },
  body: `**Bot-003 review, #999 at head \`${HEAD}\`.**\n\nReview: approved`,
  created_at: "2026-12-08T09:00:00Z",
  html_url: "https://github.com/avuny/books/pull/999#issuecomment-1",
  ...over,
})

test("a record naming the whole head sha counts, instead of being discarded for its length", async () => {
  const out = await run(pull(), { comments: [fullSha()] })
  assert.equal(out.conclusion, "success")
  assert.match(out.text, /reviewed by avuny-agent-003\[bot\]/)
})

test("a record naming a seven-character prefix counts", async () => {
  const out = await run(pull(), { comments: [fullSha({ body: `**Bot-003 review, #999 at head \`${HEAD.slice(0, 7)}\`.**\n\nReview: approved` })] })
  assert.equal(out.conclusion, "success")
})

test("a prefix that could name another commit on the pull request is refused, and says which", async () => {
  const out = await run(pull(), {
    comments: [fullSha({ body: `**Bot-003 review, #999 at head \`${HEAD.slice(0, 7)}\`.**\n\nReview: approved` })],
    commits: [
      botCommit({ sha: HEAD }),
      botCommit({ sha: `${HEAD.slice(0, 7)}ffeeddccbbaa99887766` }),
    ],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /ambiguous/)
})

test("a record naming another head is not counted, and the gate names it rather than dropping it", async () => {
  const out = await run(pull(), {
    comments: [fullSha({ body: "**Bot-003 review, #999 at head `deadbeef`.**\n\nReview: approved" })],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /did not count/)
  assert.match(out.text, /https:\/\/github\.com\/avuny\/books\/pull\/999#issuecomment-1/)
  assert.match(out.text, /which is not this head/)
})

test("a sensitive head with one short-sha record and one full-sha record has its two", async () => {
  const out = await run(pull(), {
    comments: [
      record(),
      fullSha({ user: { login: "avuny-agent-004[bot]" } }),
    ],
    files: [{ filename: ".github/workflows/tests.yml", patch: "+  pull_request:" }],
  })
  assert.equal(out.conclusion, "success")
  assert.match(out.text, /2 records required/)
})

// #2162, from the #2159 near-miss rather than from a remembered shape.
//
// #2159 was cut from `71301427` instead of `dev` `68ec88ad`, so its diff against `dev` deleted the
// #1904 region guard - `tax.service.ts`, `TAX_REGION_NOT_USABLE`, its locales and its spec - and
// every check passed, because the tests for the deleted code were deleted with it. The base here
// is the real one and so is the deleted file, so the case cannot drift into something tidier.
const STALE_BASE = "68ec88ade4de01cd05a771e74289237125fff3ea"
const CUT_FROM = "71301427d57aa6600b35f845390d2f7c0166c6bc"

test("a stale base missing a file the base has fails as a possible revert of landed work (#2162)", async () => {
  const out = await run(pull(), {
    comments: [record()],
    baseTip: STALE_BASE,
    mergeBase: CUT_FROM,
    tipFiles: [
      "apps/server/src/api/modules/tax/tax.service.ts",
      "apps/server/src/api/modules/sales-invoice/sales-invoice.service.ts",
    ],
    headFiles: ["apps/server/src/api/modules/sales-invoice/sales-invoice.service.ts"],
  })
  assert.equal(out.conclusion, "failure")
  // The class, in the words a seat can act on: a revert, not a tidy-up.
  assert.match(out.text, /possible revert of landed work/i)
  assert.match(out.text, /tax\.service\.ts/)
  // Both shas, so the seat does not have to go looking for what it is behind.
  assert.match(out.text, new RegExp(STALE_BASE.slice(0, 8)))
  assert.match(out.text, new RegExp(CUT_FROM.slice(0, 8)))
  // And why a record it may already have does not survive the fix.
  assert.match(out.text, /record taken before that rebase is void/i)
})

test("a stale base that removes nothing still goes Ready as it does today (#2162)", async () => {
  const out = await run(pull(), {
    comments: [record()],
    baseTip: STALE_BASE,
    mergeBase: CUT_FROM,
    tipFiles: ["apps/server/src/api/modules/tax/tax.service.ts"],
    headFiles: ["apps/server/src/api/modules/tax/tax.service.ts", "apps/server/src/api/new.ts"],
  })
  assert.equal(out.conclusion, "success")
  assert.doesNotMatch(out.text, /possible revert/i)
})

// #2195, from the #2193 refusal rather than from a remembered shape.
//
// #2193's purpose is to delete two `permission-checker` files that exist at its merge base and are
// unchanged on the tip. The older arithmetic (`tipPaths - headPaths`) named that a revert, and a
// rebased head then silenced the check entirely because the merge base equals the tip. Both halves
// are exercised below, in both directions.
const CHECKER_QUERY = "apps/server/src/api/modules/role/permission-checker/permission-checker.query.ts"
const CHECKER_TEST = "apps/server/src/api/modules/role/permission-checker/permission-checker.test.ts"
const KEPT = "apps/server/src/api/modules/sales-invoice/sales-invoice.service.ts"

test("a head that deletes a file present at its merge base is not named a revert (#2195)", async () => {
  const out = await run(
    pull({ body: `Refs #2191\n\nDeletes:\n${CHECKER_QUERY}\n${CHECKER_TEST}` }),
    {
      comments: [record()],
      baseTip: STALE_BASE,
      mergeBase: CUT_FROM,
      tipFiles: [CHECKER_QUERY, CHECKER_TEST, KEPT],
      mergeBaseFiles: [CHECKER_QUERY, CHECKER_TEST, KEPT],
      headFiles: [KEPT],
    }
  )
  assert.equal(out.conclusion, "success")
  assert.doesNotMatch(out.text, /possible revert/i)
})

test("a head that deletes a file which landed after its cut is still a revert (#2195)", async () => {
  const out = await run(
    pull({ body: `Refs #2191\n\nDeletes:\n${CHECKER_QUERY}` }),
    {
      comments: [record()],
      baseTip: STALE_BASE,
      mergeBase: CUT_FROM,
      tipFiles: [CHECKER_QUERY, KEPT],
      // The deleted file is absent from the merge base: it landed between the cut and the tip.
      mergeBaseFiles: [KEPT],
      headFiles: [KEPT],
    }
  )
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /possible revert of landed work/i)
  assert.match(out.text, /permission-checker\.query\.ts/)
})

test("an undeclared deletion on a rebased head fails, which is the case the revert rule cannot see (#2195)", async () => {
  // Rebased: the merge base is the tip, so the revert set is empty and only the declaration rule
  // can catch a deletion here.
  const out = await run(pull({ body: "Refs #2191" }), {
    comments: [record()],
    tipFiles: [CHECKER_QUERY, CHECKER_TEST, KEPT],
    headFiles: [KEPT],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /undeclared deletion/i)
  assert.match(out.text, /permission-checker\.query\.ts/)
  assert.match(out.text, /Deletes:/)
  // The other direction: the revert rule stays silent, so the failure is the declaration's alone.
  assert.doesNotMatch(out.text, /possible revert/i)
})

test("a declared deletion on a rebased head passes (#2195)", async () => {
  const out = await run(
    pull({
      body: [
        "Refs #2191",
        "",
        "Deletes:",
        `- \`${CHECKER_QUERY}\` (replaced by the role service)`,
        `- ${CHECKER_TEST}`,
        "",
        "## What changed",
        "The checker moved into the role service.",
      ].join("\n"),
    }),
    {
      comments: [record()],
      tipFiles: [CHECKER_QUERY, CHECKER_TEST, KEPT],
      headFiles: [KEPT],
    }
  )
  assert.equal(out.conclusion, "success")
  assert.doesNotMatch(out.text, /undeclared deletion/i)
})

test("only the undeclared path is named when a head declares some of its deletions (#2195)", async () => {
  const out = await run(pull({ body: `Refs #2191\n\nDeletes:\n${CHECKER_QUERY}` }), {
    comments: [record()],
    tipFiles: [CHECKER_QUERY, CHECKER_TEST, KEPT],
    headFiles: [KEPT],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /undeclared deletion/i)
  // Named in the failure, so a seat adds the missing line rather than re-declaring both.
  assert.match(out.text, new RegExp(CHECKER_TEST.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
  // The declared path is not repeated back as missing, so the message does not send a seat
  // looking for a declaration it already made.
  assert.equal(out.text.includes(CHECKER_QUERY), false)
})

test("a head that deletes nothing is unaffected by the declaration rule (#2195)", async () => {
  const out = await run(pull({ body: "Refs #1" }), {
    comments: [record()],
    tipFiles: [KEPT],
    headFiles: [KEPT, "apps/server/src/api/new.ts"],
  })
  assert.equal(out.conclusion, "success")
  assert.doesNotMatch(out.text, /undeclared deletion/i)
})

test("the Deletes: list stops at a blank line, a heading, or another Word: heading (#2195)", async () => {
  const { declaredDeletions } = requireFromHere("./merge-gate.cjs")
  assert.deepEqual(
    [...declaredDeletions(`Refs #1\nDeletes:\n${CHECKER_QUERY}\n\n${CHECKER_TEST}`)].sort(),
    [CHECKER_QUERY]
  )
  assert.deepEqual(
    [...declaredDeletions(`Deletes:\n${CHECKER_QUERY}\n## Notes\n${CHECKER_TEST}`)].sort(),
    [CHECKER_QUERY]
  )
  assert.deepEqual(
    [...declaredDeletions(`Deletes:\n${CHECKER_QUERY}\nRisk: none\n${CHECKER_TEST}`)].sort(),
    [CHECKER_QUERY]
  )
  // One line, comma-separated, is the same declaration.
  assert.deepEqual(
    [...declaredDeletions(`Deletes: ${CHECKER_QUERY}, ${CHECKER_TEST}`)].sort(),
    [CHECKER_QUERY, CHECKER_TEST].sort()
  )
})

// #2198, from agent-029's probe on the #2196 review rather than from a remembered shape.
//
// The declaration filter required a `/` or a `.` in the first token, so a root-level file with
// neither - `Makefile`, `Dockerfile`, `LICENSE`, `Procfile`, `CODEOWNERS` - could be declared and
// was still refused. Nothing on `dev` triggers it today; the class is real and the fix is a test.
const MAKEFILE = "Makefile"
const DOCKERFILE = "Dockerfile"

test("a head that deletes a root-level extensionless file passes when it declares it (#2198)", async () => {
  const out = await run(pull({ body: `Refs #2198\n\nDeletes:\n${MAKEFILE}\n${DOCKERFILE}` }), {
    comments: [record()],
    tipFiles: [MAKEFILE, DOCKERFILE, KEPT],
    headFiles: [KEPT],
  })
  assert.equal(out.conclusion, "success")
  assert.doesNotMatch(out.text, /undeclared deletion/i)
})

test("an undeclared root-level extensionless deletion still fails (#2198)", async () => {
  const out = await run(pull({ body: "Refs #2198" }), {
    comments: [record()],
    tipFiles: [MAKEFILE, KEPT],
    headFiles: [KEPT],
  })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /undeclared deletion/i)
  assert.match(out.text, /Makefile/)
})

test("a prose line in the Deletes list cannot declare a path nobody wrote (#2198)", async () => {
  // The parser accepts any path-shaped first token, prose included. That over-acceptance is
  // harmless only because the set is compared against paths the head actually deletes: this body
  // mentions the deleted file in prose and still fails.
  const out = await run(
    pull({ body: "Refs #2198\n\nDeletes:\nthe checker moved into the role service" }),
    {
      comments: [record()],
      tipFiles: [CHECKER_QUERY, KEPT],
      headFiles: [KEPT],
    }
  )
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /undeclared deletion/i)
  assert.match(out.text, /permission-checker\.query\.ts/)
})

test("the parser accepts root-level extensionless paths and keeps the rest of its shape (#2198)", async () => {
  const { declaredDeletions } = requireFromHere("./merge-gate.cjs")
  assert.deepEqual([...declaredDeletions(`Deletes:\n${MAKEFILE}\n${DOCKERFILE}`)].sort(), [
    DOCKERFILE,
    MAKEFILE,
  ])
  // A bulleted, backticked declaration is still read, and a trailing note after the path is not.
  assert.deepEqual([...declaredDeletions(`Deletes:\n- \`${MAKEFILE}\` (replaced by make.mjs)`)], [
    MAKEFILE,
  ])
  // `./Makefile` is a different string, as it was before this change: the declaration has to name
  // the path the tree carries.
  assert.deepEqual([...declaredDeletions("Deletes:\n./Makefile")], ["./Makefile"])
})

test("a declared bracketed route path is accepted, as it was before #2198 (#2200 review)", async () => {
  // Both reviewers caught the first version of this predicate as a regression: a Next.js route
  // group carries parentheses and brackets, so a predicate written over path characters rejected
  // paths that exist on `dev` today and the old separator test accepted. Acceptance is a union.
  const ROUTE = "apps/landing/src/app/(frontend)/[locale]/[...slug]/page.tsx"
  const out = await run(pull({ body: `Refs #2198\n\nDeletes:\n${ROUTE}` }), {
    comments: [record()],
    tipFiles: [ROUTE, KEPT],
    headFiles: [KEPT],
  })
  assert.equal(out.conclusion, "success")
  assert.doesNotMatch(out.text, /undeclared deletion/i)

  const { declaredDeletions } = requireFromHere("./merge-gate.cjs")
  assert.deepEqual([...declaredDeletions(`Deletes:\n${ROUTE}`)], [ROUTE])
})
