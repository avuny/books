# Working on Avuny Books from a local agent

This file is for an AI agent running on a developer machine, with a checkout of this repository and no access to GitHub issues, pull requests, or the fleet board. Follow it exactly. It exists so that work done locally lands without colliding with work already in flight.

## What you cannot see

- **The issue tracker.** The job you were given is written into `TASK.md` at the repo root. Read it first and treat it as the only statement of what you are building. If it is missing, stop and ask for it rather than inferring the job from the code.
- **The open pull requests.** Assume every file you touch may be changing elsewhere right now. The smaller your diff, the safer it is.
- **The decisions record.** It is in this repo, at `docs/memory/decisions.md`. Read it before making a judgement call that feels like it needs one.

## Read before you write

1. `TASK.md` the job.
2. `docs/DEFINITION-OF-DONE.md` what done means here.
3. `docs/memory/rules.md` the owner standing rules, each with its date.
4. `docs/memory/traps.md` what has already burned us.
5. `AGENTS.md` repository conventions.

## Branch

- One issue, one branch. Branch from current `dev`. Never work on `dev` or `main`.
- Name it `local/<issue-number>-<short-slug>`.
- Commit under a distinct author so your commits are identifiable in the log.

## What not to touch

- **Migration numbering.** Do not create or choose a migration number. Write the migration with the number left as a placeholder and say so in the pull request; the reviewer allocates the real number at merge. A wrong number here collides with work in flight, and it is the single most expensive mistake available in this repository.
- **`docs/memory/board.md`.** It is generated. Never edit it by hand.
- Anything `TASK.md` marks as out of scope.

## Before you push

- `git fetch origin && git rebase origin/dev`. `dev` moves several times a day, and a branch that has not been rebased is not reviewable.
- Run the checks that cover what you changed. Say in the pull request which you ran and which you did not, and do not claim a check you did not run.
- If the rebase conflicts, keep both sides where both are real changes rather than picking one, and say in the pull request what you kept.

## Handing back

- Push the branch and open a pull request against `dev`, or hand the branch to the reviewer.
- The pull request body carries: the issue number, what changed and why, what you did not do, the checks you ran, and every placeholder you left, whether a migration number, a config value or a decision you could not make.
- Do not merge. Do not push to `dev` or `main`. Do not close the issue.

## Definition of done

The unit of work is a user story: persona, acceptance criteria, definition of done, and a test user flow, with one screenshot per acceptance criterion captioned with the criterion it proves. A task closed with no journey run is not done. The full rule is in `docs/DEFINITION-OF-DONE.md`.

## Kickoff to paste

Give your local agent this block, then the issue body underneath it.

```
You are working on the avuny/books repository on my machine.

Before writing anything, read in this order:
1. TASK.md at the repo root. It is the only statement of the job.
2. LOCAL-AGENT.md at the repo root. Those are the rules for working here.
3. docs/DEFINITION-OF-DONE.md, docs/memory/rules.md, docs/memory/traps.md.

Rules that matter most:
- Branch from current dev as local/<issue>-<short-slug>. Never work on dev or main.
- Do not choose a migration number. Leave a placeholder and say so.
- Do not edit docs/memory/board.md.
- Before pushing: git fetch origin && git rebase origin/dev, then run the checks that cover what you changed.
- Do not merge, do not push to dev or main, do not close the issue.
- Hand back a pull request whose body carries the issue number, what changed and why, what you did not do, the checks you ran, and every placeholder you left.

When done, list the files you changed and anything you could not decide.
```
