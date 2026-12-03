# Workflow: review a pull request (or review batch)

Use with `.agents/skills/pr-review/SKILL.md`. This workflow is designed to minimize repeated discovery and unnecessary context loading without skipping any of the seven gates.

## 0. Set the review scope

Record the repository, target branch (normally `dev`), requested PR numbers or "all open PRs", and whether merge authority was explicitly delegated. If reviewing a batch, discover the full batch once; do not rediscover it separately for every PR.

## 1. Discover and snapshot

1. Search open PRs scoped to `avuny/books` and the requested base branch.
2. For each PR, capture: number/title, state/draft, author, base ref/SHA, head ref/SHA, linked issue references, mergeability, changed-file count, and latest update.
3. Include every matching PR in the report. Do not silently omit drafts or large PRs; label their review status accurately.
4. Identify stacked PRs by comparing each PR's head branch with other PRs' base branches. Draw the parent-to-child order before judging freshness or merge sequence.

## 2. Run cheap checks in parallel

For each PR:
- List changed filenames (one request per PR).
- Fetch workflow runs/status for the exact current head commit.
- Compare head with the **declared base branch**; check GitHub conflict/mergeability metadata.
- Fetch linked issue bodies and only the relevant issue discussion.

Do not equate "behind by zero from dev" with freshness for a stacked PR. Use the PR's actual base branch. A PR targeting `dev` should be compared with `dev`; a child targeting another PR's branch should be compared with that parent branch.

## 3. Build a small evidence map

Group changed files by risk and requirements:

| Change type | Inspect |
|---|---|
| Contracts / registry | schemas, inferred types, permissions/events, en/ar parity, lock files, consumers |
| Database / migrations | schema, migration SQL, tenant keys/FKs/indexes, rollback/upgrade implications, queries |
| Server / services / routes | route → service → repository path, permission and limits order, tenant scope, transactions, error mapping, audit, idempotency |
| Auth / tokens / secrets | credential lifecycle, hashing, expiry, revocation, rate limits, logging/redaction |
| Core / adapters | manifest and purity rule, ports, platform imports, adapter behavior, shared contract tests |
| Web / UI | containers vs pure views, API boundary, loading/error/empty states, keyboard/ARIA, en/ar, RTL, 360/1280 screenshots for screens |
| Docs / plans | source-of-truth order, issue acceptance, links, conflicts, module SPEC/PLAN/TEST-PLAN/PROGRESS, decision/ledger updates |
| Tooling / CI | actual script behavior, fixtures for each rule, workflow triggers, permissions, failure mode |

Read only the relevant parts of `AGENTS.md`, rules, specs, ADRs, and plans. Reuse already retrieved evidence within the batch. Do not fetch every module spec for an unrelated UI component.

## 4. Inspect the diff without flooding context

1. Use the changed-file list to understand the shape and size of the PR.
2. Inspect behavior-bearing hunks, tests, migrations, dependency/config changes, and docs that establish requirements. Prefer per-file patches for high-risk files over pasting a huge multi-PR diff into context.
3. Scan all changed paths. If a patch is too large/truncated, narrow by file and record what remains uninspected. Do not report a complete review if content was omitted.
4. Follow important changed symbols into their callers/consumers and tests. Search only when the answer changes the verdict.
5. Check copied/adapted code against its declared source commit, applicable Books decisions and local contracts; "copied from Books" is provenance, not proof of correctness.
6. Avoid low-value work: do not reread unchanged files, fetch unrelated docs, reproduce existing CI logs after a clear successful status, or investigate hypothetical issues unsupported by the diff.

## 5. Evaluate the seven gates

Complete the seven-gate checklist in the skill. For each gate, record one of:
- **Pass** — evidence found.
- **Finding** — concrete issue with a location and impact.
- **Not applicable** — explain briefly.
- **Not verified** — evidence unavailable or review incomplete.

Do not convert "not verified" into "pass". A PR with an unverified critical gate cannot be approved.

## 6. Form the verdict

- **Request changes:** concrete blockers/high/medium findings remain.
- **Comment:** non-blocking guidance or clarification; do not imply approval.
- **Approve:** all applicable gates pass, evidence is adequate, CI is green, and reviewer is not PR author.
- **Hold / not fully verified:** missing evidence, unavailable diff, incomplete review, pending checks, or unresolved dependency/base issues.

A PR may be technically clean but still be held for its parent PR or merge order. Explain that distinction.

## 7. Post the official GitHub record

1. Prefer inline review comments anchored to changed lines for code findings.
2. Use one concise summary review for the overall verdict; use a PR Conversation comment for cross-file requests, dependency/rebase instructions, or if formal review is unavailable.
3. If reviewing your own PR and GitHub rejects formal `REQUEST_CHANGES` / approval, post a Conversation comment once and state the limitation. Do not retry or claim a formal review was submitted.
4. Do not duplicate an inline finding in a top-level comment unless a short summary is needed.
5. Ask the contributor to push fixes to the existing PR branch and reply when ready for re-review. Do not make unrequested changes on their branch.

## 8. Re-review and merge

1. Fetch the updated PR head and changed paths.
2. Verify each earlier finding; inspect new hunks and relevant dependent context.
3. Re-check current CI, declared base, conflict state, linked issue acceptance, and stack order.
4. Approve only when all applicable gates pass. Merge only when explicitly delegated and all merge prerequisites are satisfied.
5. For a stack, merge the parent first. Then retarget/rebase the next PR, re-check its diff and CI, and proceed in order. Never merge children against an unmerged parent by bypassing protections.

## 9. Batch report template

| PR | Issue | Verdict | CI / branch | Findings / action |
|---|---|---|---|---|
| #N | #M | Request changes / Comment / Approve / Hold | green/pending/failing; base and head | concise blocker summary |

After the table, expand only on actionable findings. State any partial review, tools/tests not run, comments/reviews posted, and merges actually confirmed by GitHub.
