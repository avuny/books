# The merge gate

A pull request on `dev` merges only when a review record exists on the head that is being merged, and
every ask on that record is resolved. The gate is `.github/workflows/merge-gate.yml`, a check named
`Merge gate`. It exists because asking nicely did not work: sixteen merges to dev in one night, none of
them on a head anyone had read, and fourteen open pull requests with zero review records the next
morning after three separate reminders.

## What counts as a review record

Either of these, by someone who did not author the pull request:

- **A formal review** whose `commit_id` is the head being merged, in state `APPROVED` or `COMMENTED`.
  A `CHANGES_REQUESTED` review on the head fails the gate until it is re-submitted.
- **A comment in the house review style** that names the head's short sha, for example
  `**Bot-011 review, #1044 at head \`d2d1b3b8\`.**`. The house style is a first line matching
  `**Bot-NNN review`, and the head sha has to appear in the body.

A review on an older head does not count. That is the rebase rule made mechanical: if the head moves,
the review is void and has to be redone on the new head. This is the failure that let sixteen merges
land on unread heads, so it is the one the gate is strictest about.

## What counts as resolved

- No unchecked task items. A line matching `- [ ] something` in a record is an open ask, and the gate
  fails listing them by text.
- No `CHANGES_REQUESTED` review on the head.
- An approving signal: a formal `APPROVED` review, or a `Review: approved` line in the comment record.

An ask that is not a blocker does not belong on the record as a task item. Write it as prose, or drop
it and say why.

## A head with no checks at all

A head whose workflows never fired is not a green head, it is an empty one, and it used to look
mergeable because every check that exists had passed: none existed. The gate now reads the check runs
on the head before it reads the review record, and fails when there are none, leaving the gate's own
run out of the count because that run lands on the same head.

The message says which problem it is: the push never triggered the workflows, which is a trigger
problem and not a pass. The fix is to dispatch the workflow on the branch
(`gh workflow run <workflow>.yml --ref <branch>`) or to push again, and then let the gate re-run.

This was found on 2026-12-08 on a real pull request: a push created no workflow runs for its head
while pushes to five other branches in the same minute each created three, and a manual dispatch on
the same ref started them at once. The workflows were healthy and the runner pool was not the
problem, which is exactly the case that a "no failing checks" reading cannot tell apart from green.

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
   is ready to merge.

## Before you switch it on

Expect the whole open stack to fail the check the moment it is required, because most pull requests
have no record yet. That is the gate telling the truth, not a broken workflow. If the queue must keep
moving while records are written, switch the settings on in this order: dismiss stale approvals first,
then require the check, then require the approval. Requiring the check while fifteen pull requests have
no record stops all fifteen at once.
