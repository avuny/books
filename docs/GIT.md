## Issue, branch and PR lifecycle

For implementation work, follow these repository sources in order:
1. Root AGENTS.md and .agents/rules/70-bot-coordination.md for owner assignment, bot ownership, review and merge authority.
2. docs/WORK-TRACKING.md for claim, status, handoff and completion.
3. .agents/skills/branch-pr-lifecycle/SKILL.md for branch creation, commits, PR preparation and handoff.
4. .agents/skills/pull-request-review/SKILL.md for independent review.

Normal delivery rules:
- An open issue exists before the first commit; one issue represents one bounded task and normally one PR delivers it.
- Start implementation/docs branches from latest dev and target PRs to dev. Production/main release is separate and owner-controlled.
- Suggested branch names: feat/<issue>-<slug>, fix/<issue>-<slug>, docs/<issue>-<slug>, chore/<issue>-<slug>. Preserve existing bot-specific prefixes where required.
- Link the issue using Refs #N or Closes #N only when the PR fully completes the issue.
- Fetch and merge/rebase latest dev before final review; re-run affected checks. Re-check migration journal and generated migration SQL.
- Do not claim an issue Done while its PR is open. Close only after merge and documented evidence.
- Bot-001 merges eligible PRs to `dev` on green CI under the owner's delegated authority, including its own - but its own PRs still need an independent review record on the exact head from another reviewing bot: the merge gate rejects a record from the PR's author, 001 included. Other bot authors do not self-merge unless the owner authorizes them. No bot merges to `main` or approves a release.
- Use .github/PULL_REQUEST_TEMPLATE.md and update module PROGRESS/TEST-PLAN/package TODO files.
- A pull request must name the issue it closes with a closing keyword (`Closes #N`, `Fixes #N`, `Resolves #N`), and its author checks the issue state after the merge instead of assuming it closed. `Refs #N` belongs in a pull request that does not finish the issue; one that does finish it says so with a keyword. Twenty-three issues were built, merged to `dev` and left open on 2026-12-07 for exactly this reason: the work was on `dev`, the pull request named the issue without a closing keyword, and nothing ever closed it.
- No workflow file reaches `dev` outside a pull request, and any change under `.github/` needs a review from someone other than its author. The rule exists because of an incident: `29deebb1d` added `.github/workflows/captures.yml`, the job the whole UI review gate now depends on, to `dev` by direct push on 2026-12-07 at 19:12:40Z, unreviewed, in the same push as `35c22eec7` and `904e776fe`. It is the only commit under `.github/` in `dev`'s history whose committer is not `web-flow`, which is the mark every other workflow change on `dev` carries from going through a pull request, and the same push also broke both `.gitignore` files. It was not worse only because that workflow asked for a read-only token and used no secrets. A workflow file is the cheapest place in this repository to add a step that runs with the runner's credentials, so it does not get the benefit of the doubt.

This document retains commit message and staging guidance below; it does not replace the issue/branch/PR workflows.

## Git Commit Message Guidelines

When asked to review Git changes or suggest a commit message:

1. Inspect `git status`, `git diff`, and `git diff --cached` to understand the working tree and staged changes. Inspect relevant untracked files when necessary.
2. Understand the actual changes before describing them. Never guess the purpose or claim behavior that is not supported by the code.
3. Use Conventional Commits when appropriate: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `build`, `ci`, or `chore`.
4. Write a concise subject, ideally under 72 characters, using the imperative mood.
5. Add a moderately detailed body that explains the main changes and important implementation details. Use 3–6 bullets when multiple points warrant explanation; do not force bullets for simple changes.
6. Group related changes logically instead of listing every modified file. Mention important architectural, behavioral, or configuration changes when relevant.
7. Keep the message informative but concise. Avoid repetition, vague descriptions, and unnecessary implementation details.
8. **Always split commits by logical change:** When the working tree contains multiple distinct changes (e.g. features, bug fixes, documentation, configuration, or agent instructions), split them into separate atomic commits. Never bundle unrelated logical changes into a single commit.
9. **Provide staging commands for each commit:** For every split commit, provide the exact `git add` command specifying only the files belonging to that change, paired immediately with its proposed commit message in a copy-ready Markdown code block.
10. When the user says **"commit"** (without asking to "review" or "suggest"), execute the full commit process: run `git add` and `git commit` for each atomic commit — do not just propose commands. Only suggest (without executing) when the user explicitly asks to review or preview commit messages.

Output each proposed commit with its staging `git add` command and commit message in a Markdown code block, ready to copy and run in Git.

## Author identity for AI agents

Agents commit under their own App identity: set the git author and committer name to the bot login, `avuny-agent-00N[bot]` (`git config user.name "avuny-agent-001[bot]"` in the clone), and keep the App's noreply address. `Avuny-Bot-00N` was the name from before the Apps existed and is not a login any more, so a commit under it attributes work to an identity nobody can look up. Do not rewrite commits that are already pushed. Commits are authored as the bot's own identity, never the shared account. A push through the shared account publishes the owner's personal email on a public repository and hides which bot did the work; the merge gate fails a head whose commits are not authored as the App that opened it (#1203).
