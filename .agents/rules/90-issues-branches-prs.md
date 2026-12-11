# Rule: issue, branch and pull request lifecycle

- Every real implementation or documentation task has an open GitHub issue before its first commit, unless root owner policy documents a specific exception.
- One issue describes one bounded outcome; one normal PR implements one issue. Large initiatives use overall/concept trackers plus multiple task issues/PRs. Coordination, tracker and board issues (#117, #479, #738, #788) name several bots by design and are excepted from the one-bot rule.
- Search existing issues, PRs and active branches before creating or claiming work.
- Assignment is explicit. Do not infer ownership from area labels. Bots obey the assignee, `bot:*` label and assignment-board rules in root AGENTS.md and 70-bot-coordination. A bot works an issue when its assignee, its `bot:*` label, or a row on the assignment board (#738) names it. An unassigned, unlabelled issue in a bot's area may be claimed: comment `Claiming: Bot-00N` with a one-line plan and the branch, then start; Bot-001 records the label. A claim that overlaps another bot's claim or area waits for Bot-001's reply on that issue. No bot waits indefinitely for manual assignment.
- Ordinary feature, fix, docs and chore branches start from latest dev; PRs target dev. Production/main release is separate and owner-controlled.
- Branch names should include type, issue number and short slug: feat/N-slug, fix/N-slug, docs/N-slug, chore/N-slug. Preserve existing bot-specific naming when fleet rules require it.
- Do not overwrite a dirty working tree, use destructive reset/clean/restore commands, force-push or amend published commits without explicit authorization.
- PR must link its issue with Refs #N or Closes #N only when merge truly completes the issue; use the repository PR template.
- Before requesting merge, merge/rebase latest dev, re-check migration numbers and generated SQL, rerun affected checks and update docs/progress.
- PR-open and CI-running means In Review, not Done. Close issue only after merge and all acceptance/Definition-of-Done evidence is committed.
- Bot-001 merges eligible PRs to `dev` on green CI under the owner's delegated authority, its own PRs included - and its own PRs still need an independent review record on the exact head from another reviewing bot, because the merge gate does not accept the author's own record. Other bot authors do not self-merge: Bot-001 or a bot the owner explicitly authorizes reviews and merges. No bot merges to `main` or approves or executes a production release. The reviewer follows the pull-request-review skill and current CI/owner policy.
- Every handoff records owner, branch/PR, completed work, changed paths, exact test commands/results, migration/reconciliation evidence, decisions/blockers and next action.
- Never claim code, tests, review or merge work that was not performed.
