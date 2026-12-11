/**
 * Tests for the merge gate's rules (#1076).
 *
 * The gate is the thing that decides whether a pull request may merge, and until this file existed
 * its rules were trusted rather than exercised: #1073 added the conflicted-head rule and the only
 * proof it worked was a harness in a pull request comment, which nobody will run again.
 *
 * The test reads `.github/workflows/merge-gate.yml` and runs the script out of it against a stubbed
 * `github-script` client. It holds no copy of the rules on purpose: a copy would test the copy.
 *
 * Run: node --test .github/scripts/merge-gate.test.mjs
 */
import assert from "node:assert/strict"
import fs from "node:fs"
import { dirname, resolve } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const WORKFLOW = resolve(dirname(fileURLToPath(import.meta.url)), "../workflows/merge-gate.yml")
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor

/**
 * The `script: |` block out of the workflow, dedented. Throws rather than skipping when the shape
 * changes, because a gate test that quietly runs nothing reads exactly like a passing one.
 */
export const scriptFrom = (yaml) => {
  const lines = yaml.split("\n")
  const start = lines.findIndex((line) => /^\s*script:\s*\|/.test(line))
  if (start === -1) {
    throw new Error(
      "no `script: |` block in merge-gate.yml: the gate's shape changed and this test can no longer " +
        "exercise it. Fix the extractor rather than deleting the test."
    )
  }
  const indent = lines[start].match(/^\s*/)[0].length
  const body = []
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]
    if (line.trim() === "") {
      body.push("")
      continue
    }
    const ind = line.match(/^\s*/)[0].length
    if (ind <= indent) break
    body.push(line.slice(indent + 2))
  }
  const script = body.join("\n")
  if (script.trim().length < 500) {
    throw new Error(`read ${script.trim().length} characters of gate script, which cannot be the gate`)
  }
  return script
}

const SCRIPT = scriptFrom(fs.readFileSync(WORKFLOW, "utf8"))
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

const greenChecks = [{ name: "Typecheck & build" }, { name: "Unit tests" }]

/**
 * The stubbed `github-script` client. `paginate` throws on a target it does not know rather than
 * returning `[]`: an empty list makes the cases that expect a failure pass while exercising
 * nothing, which is the same silent-empty the extractor guard above prevents, one level down.
 */
const client = ({ pr, reviews = [], comments = [], checkRuns = greenChecks, published = [] } = {}) => {
  const github = {
    rest: {
      pulls: { get: async () => ({ data: pr }), listReviews: () => {} },
      issues: { listComments: () => {} },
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
      throw new Error(
        "the gate paginated a target this stub does not recognise. Returning [] here would hand every " +
          "list back empty, and the cases that expect a failure would pass while exercising nothing."
      )
    },
  }
  return github
}

/** Run the gate's own script against a stubbed client and return what it published. */
const run = async (pr, { reviews = [], comments = [], checkRuns = greenChecks } = {}) => {
  const published = []
  const failed = []
  const github = client({ pr, reviews, comments, checkRuns, published })
  const core = { info: () => {}, warning: () => {}, setFailed: (m) => failed.push(m) }
  const context = { repo: { owner: "avuny", repo: "books" }, payload: { pull_request: { number: 999 } } }
  await new AsyncFunction("context", "github", "core", SCRIPT)(context, github, core)
  const check = published.at(-1)
  assert.ok(check, "the gate published no check at all, which is a failure to evaluate rather than a pass")
  return {
    conclusion: check.conclusion,
    title: check.output.title,
    text: check.output.summary || "",
    failed: failed.length > 0,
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

test("a follow-up re-review in the agent name counts as a record (#1288)", async () => {
  const reReview = record({
    user: { login: "avuny-agent-008[bot]" },
    body: `**avuny-agent-008 — re-review of the new head \`${SHORT}\`, replacing my earlier record.**\n\nReview: approved`,
  })
  const out = await run(pull(), { comments: [reReview] })
  assert.equal(out.conclusion, "success")
  assert.match(out.text, /reviewed by avuny-agent-008\[bot\]/)
})

test("a legacy header below an opening line still counts (#1288)", async () => {
  const buried = record({
    body: `Re-checking after the push.\n\n**Bot-003 review, #999 at head \`${SHORT}\`.**\n\nReview: approved`,
  })
  const out = await run(pull(), { comments: [buried] })
  assert.equal(out.conclusion, "success")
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

test("a pull request based on a feature branch that closes an issue fails", async () => {
  const out = await run(pull({ base: { ref: "feature/x" }, body: "Closes #123" }), { comments: [record()] })
  assert.equal(out.conclusion, "failure")
  assert.match(out.text, /not `dev`/)
})

test("the stub throws on a paginate target it does not recognise, rather than returning empty", async () => {
  const github = client()
  await assert.rejects(() => github.paginate("github.rest.pulls.listReviews", {}), /does not recognise/)
})

test("the extractor refuses a workflow whose shape changed, rather than testing nothing", () => {
  assert.throws(() => scriptFrom("jobs:\n  gate:\n    steps:\n      - uses: actions/github-script@v7\n"), /no `script: \|` block/)
  assert.throws(() => scriptFrom("steps:\n  - with:\n      script: |\n        core.info('hi')\n"), /cannot be the gate/)
})
