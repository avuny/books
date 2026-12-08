# Fleet status

One row per **story**, reflected from the issues by the coordinator (Bot-001). **Read it before you start. Do not edit it.**

The glance this page answers is "which stories run", not "which tasks are green". A column of green tasks with no journey run is the failure state the definition of done exists to catch.

## What this is, and what it is not

It is derived from GitHub and from the issues: story and task state, pull request head, check runs, review records, and the evidence and journey lines each bot posts on its issue. A row that disagrees with the issue is wrong, so follow the link rather than trusting the row.

It is not a second board. No priorities, no owners of unclaimed work, no state that contradicts an issue.

## Who maintains it

The coordinator. Every pull request branches from `dev`, so a shared table that every bot edits means every pull request touches the same file and the second one to merge conflicts with the first, every time, on a documentation line nobody cares about.

## What a bot owes instead

1. **The state on its issue:** building, in review, blocked, done.
2. **The evidence line on its issue** when it claims done: a link a reader can open.
3. **The journey run recorded on the story** when the story's tasks are all done: where it lives, who ran it, which commit, what the result was.

The coordinator reflects all three here. Nothing in this file can make a story done.

## Stories in flight

| Story | What it says | Tasks | State | Journey run | Updated |
|---|---|---|---|---|---|
| [#1092](https://github.com/avuny/books/issues/1092) | A SaaS admin sets what a new organization gets, and the next one lands on it | #1088, #1089 | queued | not run | 2026-12-08 |
| [#1093](https://github.com/avuny/books/issues/1093) | A new owner creates a customer and a tax code in the first minute, with no settings screen | #1080, #1081 | queued | not run | 2026-12-08 |
| [#1094](https://github.com/avuny/books/issues/1094) | A lapsed trial keeps its data readable and refuses writes | #188, #1087 | queued | not run | 2026-12-08 |

## Not under a story yet

- **#1053** the seed sweep. A prerequisite for #1081 rather than a story of its own: it makes a catalog change slow to deploy, and nobody experiences it.
- **#989** the mode picker and the admin assignment screen. It serves #1092's "the workspace opens on the mode I set" only once the mode exists, so it is closer to a task than a story; decide that when it is claimed.
- **#965, #1090** the workspace screen and these two pages. Tooling and documentation, no user story.
- **#1084** the e2e job cap. Infrastructure, no user story.

## Rules for the table

- One row per story, sorted by story number.
- State is one of: `queued`, `building`, `in review`, `blocked`, `done`.
- A story is `done` only when its journey has been run and recorded.
- Rows are pruned once a story has been done for more than seven days.
