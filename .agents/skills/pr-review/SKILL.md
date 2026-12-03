---
name: pr-review
description: Review one pull request or a batch of pull requests against Hub requirements efficiently and leave evidence-based GitHub feedback.
---

# Pull request review skill

Use this skill whenever reviewing, approving, requesting changes on, or re-reviewing a pull request in `avuny/books`. Follow `.agents/workflows/review-pr.md` for the execution sequence.

## Objective

Protect correctness and project constraints while spending review effort where the diff carries risk. A green CI run is necessary, not sufficient. Review the proposed change, not the contributor's intentions or PR description.

## Non-negotiable principles

- Review against the PR's **actual base branch**, linked issue, current `AGENTS.md`, applicable `.agents/rules/`, relevant specs, and accepted ADRs.
- Treat PR descriptions and test claims as claims to verify. Do not present unrun tests, unseen files, or inferred behavior as verified.
- Inspect the changed paths first. Read only the relevant requirements and source context; do not reload broad docs or the whole repository without a reason.
- Review every behavior-bearing changed file. Prioritize high-risk files, but do not call a partial inspection exhaustive.
- Report only actionable, evidence-backed findings. Do not turn preferences, speculative risks, or already-fixed issues into blockers.
- Keep contributor ownership intact: request changes on the existing PR; do not silently edit its branch, force-push, bypass CI, or merge a PR you authored, except a docs-only PR, which the repo exempts from the no-self-merge rule (see `AGENTS.md` and `.agents/rules/40-bot-coordination.md`).
- Keep the official review record in GitHub. Use inline review comments for precise findings when available; use a concise PR Conversation comment for cross-file guidance, coordination, or when GitHub prevents a formal review (for example, reviewing your own PR). Be transparent about which kind of review was actually submitted.

## The seven review gates

A PR is merge-ready only when all applicable gates pass.

### 1. Issue, scope, and acceptance

- Identify the linked issue(s) and read their actual body, acceptance criteria, and relevant discussion.
- Confirm the PR implements the intended slice and does not silently expand scope.
- Distinguish `Closes #N` from `Refs #N`: a partial slice must not close an issue whose acceptance criteria remain incomplete.
- Where no issue is linked, establish whether this is an authorized docs/maintenance exception; otherwise ask for traceability rather than inventing an issue.

### 2. Documentation and architecture alignment

- Read root `AGENTS.md`, the relevant `.agents/rules/*.md`, applicable skill/workflow, module `SPEC.md` / plans, and relevant ADRs.
- Resolve authority conflicts using the repository's documented hierarchy. A newer note does not automatically supersede an active rule unless the change says so clearly.
- Check that the PR updates required specs, progress, registry, ledger, or decision records for its scope.
- For shared packages and runtime boundaries, inspect the relevant package `AGENTS.md`, package manifests, generated exports, and import-boundary constraints.
- For UI changes, check English/Arabic parity, RTL-safe logical styling, responsive behavior, accessible interaction, and required screenshots when actual screens change.

### 3. Correctness and behavior

Trace the changed code through its real callers and failure paths. Check relevant invariants, state transitions, edge cases, null/empty inputs, ordering, retries, idempotency, concurrency, error propagation, and backward compatibility. For copied/adapted code, check the adaptation rather than assuming the source implementation is correct for Books.

### 4. Security and isolation

Apply the checks relevant to the change:
- Organization scoping on every read and write; verify not-found behavior does not reveal another organization's resources.
- Permission checks in services, fail-closed behavior, and the required order: permission, limits, business rules.
- Input validation at trust boundaries; safe rendering and output handling.
- No secrets in source, logs, errors, URLs, or activity metadata. Check token hashing, expiry, revocation, and rate limits where applicable.
- Transaction boundaries, audit/event consistency, and authorization races for mutating operations.
- Shared contracts, utilities, and browser code must not import database or server-only dependencies; Worker- and Node-specific APIs must stay within the runtime boundaries documented by the relevant package.
- Do not label a risk as exploitable unless the path and preconditions are demonstrated.

### 5. Design, quality, and scope

Check dependency direction, module boundaries, single sources of truth (contracts and registry), naming, duplication, error/result conventions, migration compatibility, accidental public API changes, unnecessary dependencies, and whether the implementation is simpler than the problem requires. Separate functional defects from optional cleanup.

### 6. Tests and CI

- Check whether new behavior and important failure cases have appropriate tests. Follow `AGENTS.md` and the applicable test plan; copied code still needs Hub-appropriate coverage.
- Inspect the actual GitHub Actions status for the current PR head and note pending, cancelled, skipped, or missing checks.
- Run focused tests locally only when a working checkout/runtime is available. State clearly what was and was not run.
- A passing pipeline does not prove coverage, security, or correctness. A missing required check is not a pass.
- Docs-only changes may not need application tests, but validate links, references, consistency, and generated/docs checks where configured.

### 7. Branch freshness, conflicts, and dependency order

- Check GitHub mergeability/conflict state and compare the PR head with its **declared base**.
- Detect stacked PRs from base/head branch names and linked parent PRs. Review a child against the correct parent; do not misreport it as stale solely because it is not directly based on `dev`.
- Before merging a stack, merge/rebase the parent first, retarget the child as appropriate, then re-check its changed diff, CI, and conflicts.
- Never force-push or bypass branch protections to make a PR appear mergeable.

## Books-specific checks

Apply the repository's own constraints rather than importing assumptions from another codebase:

- Read root `AGENTS.md` and every relevant package-level `AGENTS.md`; use the linked module's `SPEC.md`, `IMPLEMENTATION-PLAN.md`, `TEST-PLAN.md`, `PROGRESS.md`, and current registry/decision docs as applicable.
- Contracts are the source of truth. Check that API schemas, error codes, locale keys and inferred types come from `packages/contracts`; `z` is imported from `@avuny/zod`; generated API client changes follow `pnpm openapi:generate` then `pnpm api:generate`.
- Check organization isolation on every read/write, including composite foreign keys and queries. A user must not see another organization's data; return the repository's intended not-found behavior where required.
- Verify service-layer permission and entitlement/plan-limit enforcement, not just route or UI hiding. Check audit events and transaction boundaries around side effects.
- Database migrations are append-only. Compare migration numbering and Drizzle journal order with the latest `dev`; do not rewrite an applied migration. The Neon HTTP database client does not provide real rollback semantics for multi-statement transactions, so verify that partial-failure recovery is explicitly handled rather than assuming atomicity.
- For quantity and money fields, check the repository's numeric-string/decimal conventions; do not accept floating-point storage or arithmetic where the domain requires exact values.
- For web changes, verify generated route/client artifacts, pure view/container boundaries, user-facing copy in English and Arabic, RTL-safe logical styling, light/dark theme tokens, accessible interaction, and inspected screenshots where the PR changes screens.
- For tests, apply the repository's unit, contracts, API integration and Playwright E2E layers as relevant. A successful test command in the PR description is not evidence; inspect the current CI runs for the exact head SHA.
- For user-facing features/fixes, check the required `CHANGELOG.md` entry and module `PROGRESS.md` / `docs/features/REGISTRY.md` updates when applicable.

## Finding quality and severity

Only raise a finding when you can point to evidence in the changed code or an unmet requirement.

Use these severities consistently:

- **Blocker:** security/isolation exposure, data loss/corruption, broken critical flow, or a hard acceptance/architecture violation that must be fixed before merge.
- **High:** significant incorrect behavior, important failure path missing, or an important required test/contract missing.
- **Medium:** meaningful maintainability, accessibility, compatibility, or test gap that should be fixed in this PR.
- **Low / suggestion:** optional improvement; never disguise it as a merge blocker.

Every actionable finding should include:
1. Exact file and line (prefer an inline comment on the changed line).
2. Reproducible scenario or concrete code path.
3. User/system impact.
4. Specific expected correction and, where useful, the regression test.

Before posting, ask: "Can the contributor reproduce this from the evidence I cite?" If not, investigate more or phrase it as a question, not a defect. Avoid duplicate comments and do not repeat a finding that a newer commit already fixed.

## GitHub review decisions

- **Request changes** when one or more blocker/high/medium findings remain. Prefer GitHub's formal `REQUEST_CHANGES` review with inline comments.
- **Comment** when a question, clarification, or non-blocking observation should be recorded without blocking approval.
- **Approve** only when all seven applicable gates pass and the reviewer is not the PR author.
- If formal review is rejected because the reviewer is the PR author, do not keep retrying. Use a clearly titled PR Conversation comment and state that formal approval/request-changes was unavailable. The PR still needs an independent reviewer.
- A top-level comment is appropriate for cross-file requests, rebase instructions, or status notes; avoid posting the same finding both inline and again as a duplicate top-level list.
- Merge only when explicitly delegated by the repo workflow/owner, all gates pass, required checks are green, dependency order is satisfied, and GitHub confirms the merge. Never self-merge, except a docs-only PR, which the repo exempts (`AGENTS.md`, `.agents/rules/40-bot-coordination.md`). If those files and this one differ, the repo rule wins.

## Re-review after updates

- Fetch the latest PR metadata, commit SHA, changed paths, and review discussion again.
- Verify each previous finding against the new code and tests; mark it resolved only with evidence.
- Inspect all new/changed hunks and any rebased context that could change the conclusion. Do not repeat a full review of untouched files unless the base or relevant dependencies changed.
- Re-check CI, base/stack relationship, mergeability, and issue acceptance. A contributor saying "fixed" is not evidence by itself.
- Close the loop in the PR conversation with a concise status and remaining findings.

## Efficient output format

For a batch, provide a compact table with PR, issue, verdict, and key blocker(s). Expand only on findings. For each PR, state:
- What was inspected (and what was not, if review was partial).
- CI status and the commit SHA checked.
- Base/stack relationship and mergeability.
- Findings with file/line, severity, and requested action.
- GitHub review/comment links and whether anything was merged.

Never label a PR "approved" or "merged" unless GitHub confirms it. Use "not fully verified" when the evidence is incomplete.
