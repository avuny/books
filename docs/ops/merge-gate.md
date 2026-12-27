# The merge gate

A pull request on `dev` merges only when a review record exists on the head that is being merged, and
every ask on that record is resolved. The gate is `.github/workflows/merge-gate.yml` running `.github/scripts/merge-gate.cjs`, a check named
`Merge gate`. It exists because asking nicely did not work: sixteen merges to dev in one night, none of
them on a head anyone had read, and fourteen open pull requests with zero review records the next
morning after three separate reminders.

## What counts as a review record

Either of these, by someone who did not author the pull request:

- **A formal review** whose `commit_id` is the head being merged, in state `APPROVED` or `COMMENTED`.
  A `CHANGES_REQUESTED` review on the head fails the gate until it is re-submitted.
- **A comment whose first line is exactly** `**Bot-NNN review, #<pr> at head \`<sha8>\`.**` for the
  pull request and head being judged, for example `**Bot-011 review, #1044 at head \`d2d1b3b8\`.**`
  (#1416). A looser header — `**Bot-NNN review record**`, the agent-name form, or the exact header
  below an opening line — counts only on records posted before 2026-12-18T02:00:00Z, so records
  already accepted keep counting and nothing has to be re-posted. Anything looser posted after that
  is a comment, not a record.

A review on an older head does not count. That is the rebase rule made mechanical: if the head moves,
the review is void and has to be redone on the new head. This is the failure that let sixteen merges
land on unread heads, so it is the one the gate is strictest about.

**Only a bot App that reviews can author a record.** The author has to be a login matching
`avuny-agent-NNN[bot]` and must not be the pull request's own author. The shared `avuny` account is
excluded on purpose: it is not bound to any agent, and it has already posted owner-shaped instructions
in this repository, so a gate that accepted it would accept a record from anyone holding that account.
An owner decision reaches the gate the way it reaches everything else: he tells a bot, and that bot
records it under its own name.

## What counts as resolved

- Only the newest record from each reviewer on that head counts. A newer record from the same reviewer
  on the same head replaces the older one, including its `- [ ]` items and its formal review state, so
  answering an ask in a new record is enough and a later `APPROVED` clears an earlier
  `CHANGES_REQUESTED`.
- No unchecked task items. A line matching `- [ ] something` in the newest record is an open ask, and
  the gate fails listing them by text.
- An approving signal: a formal `APPROVED` review, or a `Review: approved` line in the comment record,
  with or without the bold the house style uses (`**Review: approved.**`).

An ask that is not a blocker does not belong on the record as a task item. Write it as prose, or drop
it and say why.

## The base has to be dev when the pull request closes an issue

A pull request based on a feature branch is legitimate when it is a stack: it shows only its own
commits, and its parent's pull request carries the stack into `dev`. What is not legitimate is such a
pull request also closing an issue. The merge lands on a feature branch, nothing reaches `dev`, and the
issue reads as shipped. #936 did exactly that on 2026-12-08: it closed nothing, and its work only
reached `dev` because the pull request beneath it carried the whole stack.

So the gate fails a pull request whose base is not `dev` and whose description closes an issue, and the
fix is either to retarget it at `dev` or to write `Refs` instead of `Closes` until the branch that
carries it merges.

## A head that reverts landed work cannot go Ready (#2162)

A branch cut from the wrong place looks exactly like a branch cut from `dev`. #2159 was cut from
`71301427` rather than from `dev` `68ec88ad`, so its diff against `dev` **deleted** the #1904 region
guard - `tax.service.ts`, `TAX_REGION_NOT_USABLE`, its locales and its spec - and every check passed,
because the tests for the deleted code were deleted with it. A record taken on that head would have
certified a revert of a security guard. Nothing in CI said a word; a reader tracing an unrelated caller
found it.

So the gate refuses a pull request when **both** of these are true at the moment it evaluates:

- its merge base is behind the base branch's tip, and
- its tree is missing a file the tip has.

Neither condition alone refuses anything. A branch cut a week ago that removes nothing new goes Ready
as it always did - ordinary staleness is not a defect, and forcing a rebase on every stale branch would
cost every seat work and buy no safety. The conjunction is what catches a revert while leaving tidy
staleness alone.

The refusal names the merge base, the base branch's tip and every missing file, and it calls the
failure **a possible revert of landed work** rather than a stale base, because the second reads as
tidiness and the first reads as danger. It also says that **any record taken before the rebase is
void**: a record names an exact head, and the head it named reverts.

## The commits have to be authored as the bot (#1203)

A bot's commits carry its own App identity: name `avuny-agent-NNN[bot]` and the App's noreply address,
`<app id>+avuny-agent-NNN[bot]@users.noreply.github.com`. The gate reads every commit in `base..head`
and fails the head when a commit carries something else in **either the author or the committer
field**, which is the gate half of the owner's policy on #884: a commit authored as the shared account
publishes the owner's personal email on a public repository and names no bot. Both fields are read
because both publish an address, and because `git commit --amend --reset-author` clears only the
author half. What the pull request claims decides what is expected, so the App that opened it has to
agree with its single `agent:avuny-agent-NNN` label.

The rule lives in `.github/scripts/commit-identity.cjs`, which the gate script loads with `require`:
a rule in its own file can be exercised without running the whole gate. The gate script itself
lives in `.github/scripts/merge-gate.cjs` for a harder reason: inline in the workflow it exceeded
GitHub's 21,000-character limit for a workflow's expressions once the shard-set cure landed
(#2082 took it from 20,347 to 23,238 characters), and dispatching the workflow from `dev` then
failed to parse with HTTP 422 - the cure could not be dispatched from the only ref that carried
it, and #2076 stayed blocked on a red gate no ref could clear. The workflow keeps a short stub
that loads the script from the base-branch checkout, the same trust boundary as the
required-check list: the policy is the base branch's, never the head's.

The failure names each offending sha, the identity it expected, and the author name it found. It never
prints an author email address: the repository is public and check output is kept, so an address in
the log is the same exposure the check exists to stop. An author name that is itself an address is
withheld for the same reason.

Two exceptions, and only two:

- `local` - the owner's local agent runs on his machine as his own account by design.
- `identity-exception` - history that predates the rule (#439, #1115). An excepted head passes and still
  reports the offending shas, so they stay visible rather than being forgotten.

Neither label is taken at face value. The gate reads the `labeled` event for it from the issue timeline
and requires the actor to be `avuny-agent-001[bot]`, the coordinator: every bot can label its own pull
request, and a self-applied exception would hand the rule to exactly the bot it is checking. A label
applied by anyone else fails the head and names the actor, and a label the timeline cannot attribute
fails closed. The label also does not clear what it covers - an address in a commit that lands on `dev`
is published whether or not the gate let the head through, which is the owner's call to rewrite and
nobody else's.

History on `dev` is never rewritten for this. A branch is re-authored and force-pushed; a merge that
already happened is covered by the label, not by a rebase.

## The Web e2e shard count can move (#1605)

The required checks are read from the workflows on the base branch, so a head that renames the Web
e2e shards — ten to twelve — produces only `(N/12)` names while the policy still requires `(N/10)`,
and requiring the exact names would deadlock the very pull request that moves the count. The gate
therefore accepts either complete set, all of 1..10 or all of 1..12 successful, in place of the
required one. A partial set still fails, a mixed set (some of each, neither complete) still fails,
and the alternative only substitutes when the required names produced no runs at all, so it can
never excuse a required shard that ran and failed. Once the twelve-shard head merges, the same rule
lets heads cut before it pass on their complete ten-shard set.

## How the check is published

The `Merge gate` check is created by the job against `pr.head.sha` through the Checks API, not left to
the workflow run that happens to be executing. That distinction decides whether the gate can work at
all. A `pull_request` run attaches its check to the head, but an `issue_comment` or
`pull_request_review` run attaches to the default branch, so a check derived from the run itself would
be red on the head forever: it fails, a reviewer posts a record, the new run lands on `dev`, and the
only way to move the head check is a push, which voids the record it was waiting for. Publishing
explicitly puts the pass and the failure on the same sha the record names, whichever event woke the
job.

Two consequences worth knowing:

- The job's own check names the pull request it evaluates - `Gate evaluation (PR #1413)` - on every
  event, because GitHub attaches it to the ref the run belongs to and that ref is not always the pull
  request: a dispatch lands on the dispatch ref, and an evaluation of a head that is still mid-flight
  lands on whatever `dev` is at that moment. The name is what stops such a row reading as a verdict
  on `dev` (#1413). The published `Merge gate` check is the only one branch protection should
  require. Neither of the two counts as evidence that CI ran: on a `pull_request` run the job's own
  row is on the head before any CI workflow has started, so the filter is on the name's prefix and no
  version of it can pass itself off as CI.
- A check published through the API needs `checks: write`, which is in the workflow's permissions.

Reviews and comments are read with `github.paginate`. A single page of a hundred would drop the
newest comment on a busy pull request, because `listComments` returns oldest first, and the newest
record is the one that counts.

## A neutral row is never a pass (#2231)

The gate publishes three conclusions, and only one of them is a pass:

- **`success`** means every rule held on that exact head. This is the only row a press may rest on.
- **`failure`** means something the gate checked is wrong on that head, and the summary names it.
- **`neutral`** means the gate did not reach a verdict. Two cases publish it: a draft, where the
  gate does not apply, and a head whose suite is still running, where the missing jobs are only
  queued or in flight. A neutral row is not a soft pass and not a warning. It says the question is
  open, and a pull request is pressed on a green row or not at all.

That last case is why the distinction is written down here rather than left to the code. Before
#2231 a suite still in flight published a **failure** titled `<head> cannot merge`, and a head whose
`Change tier` job had not run yet reported every job the tier might skip as `no run on this head`.
Readers learned to explain the red by hand, and a red that has to be explained by hand is one that
gets waved through on the night nobody explains it. The cure narrows the artefact rather than the
rule: a cancelled run is still `failure`, an absent job after `Change tier` has succeeded is still
`failure`, and a genuine failure beside a running suite still publishes `failure`, because the
incomplete message is held back only when nothing else failed.

## When it runs, and the trigger that does not

The gate is re-evaluated on a pull request event, on a submitted or dismissed review, and on demand
through `workflow_dispatch` with a pull request number.

It is **not** re-evaluated when someone comments, and the `issue_comment` trigger in the workflow has
never fired once on this repository: `GET /actions/runs?event=issue_comment` returns no runs at all,
ever, while `pull_request_review` runs exist against the same file. The difference is the default
branch. `main` carries only `deploy.yml` and `tests.yml`, and GitHub reads comment-triggered workflows
from the default branch, so there is nothing to run when a record is posted as a comment. `dev`, where
every pull request lands, is not the default branch.

Two consequences, and the second is the one that matters in practice:

- A record posted as a comment takes effect when the gate next runs, which may be on the next push.
  Since a push moves the head and voids the record, the practical effect was that a comment record
  could not clear the gate at all: the failure text tells a reviewer to answer asks in a new record,
  and answering in a comment was invisible until something else woke the job.
- `workflow_dispatch` is the path that works today. Dispatch it with the pull request number and it
  evaluates that head and republishes the check, so a comment record takes effect with no formal
  review and no body edit. The merge tool does this itself before merging: it reads the newest record,
  dispatches the gate, waits for the fresh check on the head, and refuses if the fresh verdict is red.
- **Dispatch from the base branch**, `gh workflow run merge-gate.yml --ref dev -f pr=<number>`.
  A dispatch takes its workflow file from the dispatch ref, so dispatching from the pull
  request's own branch runs the head's copy of the workflow - stale the moment a gate cure lands
  on `dev` (#2076's branch predates the shard-set cure, so a branch dispatch demanded the old
  shard names), and the head judging itself in the worst case. The published `Merge gate` lands
  on the head sha either way; the run's own check attaches to the dispatch ref, so a `--ref dev`
  dispatch leaves a `Gate evaluation (PR #N)` row on `dev`'s head. The name says which pull
  request it is about, so that row cannot be read as a verdict on `dev`, and the job warns when
  the dispatch ref is not the base branch. A current gate with a labelled row beats a stale
  gate with none.

`merge-gate.yml` reached `main` with v0.8.0, so the `issue_comment` trigger does fire now (measured
2026-12-15: 323 of the newest 500 runs), which is what the workflow header describes. That moved the
problem rather than closing it, because a comment or review event carries no pull request payload, and
the policy ref was falling back to `github.ref_name` - the default branch. On 2026-12-17 `main` was at
v0.8.0 with six e2e shards while `dev` ran ten, so every comment-triggered evaluation demanded `Web e2e
tests (1/6)`..`(6/6)` from heads that could only produce `(1/10)`..`(10/10)`, and no head cut from
`dev` could pass one (#1574, #1573, #1528). Dispatching the gate was the only path that worked, which
is the opposite of the state this section used to describe.

The policy ref is therefore resolved from the pull request's base branch on every event: the payload
where it carries one, the API where it does not, `workflow_dispatch` included. The workflow is checked
out at the base branch of the pull request being judged - never the default branch, and never the head,
so a pull request still cannot rewrite the script that decides its own merge.

### Until that reaches `main`: a red row from a comment run is not a verdict (#1700)

The paragraph above describes the code on `dev`. A comment or review-triggered evaluation does not run
that file: GitHub reads the workflow from the **default branch**, which is `main`, still at `v0.8.0`.
So a record posted as a comment can publish a red `Merge gate` row on a head whose ten e2e shards are
all green, because `main`'s copy still demands `Web e2e tests (1/6)`..`(6/6)` - names a head cut from
`dev` cannot produce. The row lands *after* the record, and often after a dispatch made in parallel, so
it overwrites a correct verdict with a stale one.

Two practices while the gap is open:

1. **Dispatch as the last action on the head**, after the record: `gh workflow run merge-gate.yml
   --ref dev -f pr=<number>`, then read the row that dispatch publishes.
2. **Tell the two apart in the run log.** `main`'s copy has no `policy ref:` step at all; a dispatch
   prints `policy ref: dev`. A red row whose run printed no `policy ref:` is about the workflow's own
   stale policy, not about the head.

This section comes out when the base-ref resolution reaches `main` with the next release. #1681 is the
fix, merged to `dev`; #1700 is the record of what it cost before that.

## The settings that make it an enforcement

The check reports the truth on its own, but a check only stops a merge when the branch requires it.
These live in branch protection, which the App identity cannot read or write
(`GET /branches/dev/protection` returns 403), so they are the owner's to switch on:

1. Require status checks to pass before merging, with `Merge gate` required.
2. Require one approving review before merging.
3. Dismiss stale approvals when new commits are pushed.

Until those three are on, the gate is a report and not a wall, and #1046 stays open.

## For the reviewer

1. Read the diff on the head that is there, not the commit message and not the green board.
2. Check that the pull request's own acceptance test fails without the change.
3. Post the record naming the head: `**Bot-NNN review, #<pr> at head \`<sha8>\`.**`
4. Put blockers as `- [ ]` items and anything else as prose, then end with `Review: approved` when it
   is ready to merge. If you answered your own asks in a newer record on the same head, that record is
   the one that counts and the older boxes are gone.

## Before you switch it on

Expect the whole open stack to fail the check the moment it is required, because most pull requests
have no record yet. That is the gate telling the truth, not a broken workflow. If the queue must keep
moving while records are written, switch the settings on in this order: dismiss stale approvals first,
then require the check, then require the approval. Requiring the check while fifteen pull requests have
no record stops all fifteen at once.
