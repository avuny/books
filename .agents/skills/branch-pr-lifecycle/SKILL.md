---
name: branch-pr-lifecycle
description: Safely claim an assigned GitHub issue, create an issue-scoped branch, commit work and open a PR to the repository's development branch.
---

# Branch and PR Lifecycle Skill

Use for implementation or documentation work tracked by a GitHub issue. Follow root AGENTS.md and .agents/rules/70-bot-coordination.md first; those rules govern bot ownership, review and merge authority.

## 1. Preflight

- Read the issue and its exact SPEC/plan/progress/test-plan references.
- Confirm issue is assigned to you or the owner has explicitly authorized you to take it.
- Check #479 for owner decisions/blockers and #117 for bot handoffs as root AGENTS requires.
- Inspect open PRs and branches for overlapping files/schema/migration work.
- Confirm the intended base branch is dev for ordinary feature/docs work. Never target main directly for implementation.
- Inspect local git status --short --branch; never overwrite uncommitted work.

## 2. Branch

Fetch latest refs and start from current dev:
1. git fetch origin
2. git switch dev
3. git pull --ff-only origin dev
4. git switch -c <type>/<issue-number>-<short-slug>

Recommended branch names:
- feat/<issue>-<slug> — behavior/features;
- fix/<issue>-<slug> — bug fixes;
- docs/<issue>-<slug> — documentation/agent workflow;
- chore/<issue>-<slug> — tooling/maintenance.

A bot-specific prefix may be retained when required by the existing fleet convention, but still include the issue and scope in the issue/PR. Do not rename old branches.

Never create a branch from a stale local dev branch. If switching branches would disturb work, stop and preserve the working tree rather than using destructive cleanup.

## 3. Implement and commit

- Keep the branch scoped to one issue. Split unrelated work into separate issues/PRs.
- Follow package AGENTS/skills and the issue's acceptance criteria.
- Add tests with each behavior; do not postpone all testing to the end.
- Before a migration, inspect latest dev and migration journal; reserve the next migration number only at finalization.
- Use docs/GIT.md and git-commit-script skill for Conventional Commits and atomic changes.
- Stage precise paths; do not use blanket git add -A in a shared/dirty worktree.
- Update module PROGRESS, TEST-PLAN, package TODO and registry as required.
- Do not commit generated artifacts unless the repository pipeline says they are tracked.

## 4. Before opening the PR

- Re-fetch and merge/rebase latest origin/dev per root AGENTS; resolve conflicts and re-run relevant checks.
- For DB changes, inspect current migrations on dev and reserve the next migration number only at finalization. Read generated SQL and run fresh/legacy fixtures.
- Run the exact tests and validation required by the issue and package AGENTS. Record exact commands and outcomes.
- Check git diff --check, changed paths and status; ensure no unrelated files/secrets or accidental generated files.
- Ensure docs/issue/progress status is In Review, not Done.

## 5. Open the PR

- Target dev.
- Title follows Conventional Commit style where appropriate.
- Include Refs #N for continuing work or Closes #N only if merge truly completes the entire issue.
- Use .github/PULL_REQUEST_TEMPLATE.md.
- Describe scope, non-scope, decisions, migrations/data effects, tests and remaining gaps.
- Link exact spec and progress files.
- Never claim tests passed unless executed.
- Do not mark the issue Done merely because the PR exists.

## 6. Review and merge

- Run .agents/skills/pull-request-review/SKILL.md as a reviewer when assigned.
- Bot-001 merges eligible PRs to `dev` on green CI under the owner's delegated authority, its own PRs included. Every other bot author does not merge its own PR: Bot-001 or a bot the owner explicitly authorizes reviews and merges on green CI. No bot merges to `main`, approves a production release or dispatches a production deployment. Docs-only PRs may be reviewed more lightly, but the merge authority does not change: a bot other than Bot-001 still does not merge its own PR, docs-only included.
- Merge to dev only under the repository's existing authority and CI policy.
- Production/main release is a separate owner-controlled release process.

## 7. Handoff / resume

Leave a self-contained issue comment:

Status:
Owner:
Branch / PR:
Completed:
Changed paths:
Tests (commands + results):
Migration / reconciliation:
Open decisions / blockers:
Next action:

A new contributor reads the latest issue comment, linked PR, PROGRESS Next action and actual merged code. Verify stale claims rather than trusting them. Continue from the first unchecked acceptance criterion, not from chat memory.
