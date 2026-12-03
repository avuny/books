# Rule: pull request review

- Before reviewing any PR, read `.agents/skills/pr-review/SKILL.md` and execute `.agents/workflows/review-pr.md`. Do not rely on CI status or the PR description alone.
- Review against the PR's actual base branch, linked issue acceptance criteria, root `AGENTS.md`, relevant package-level `AGENTS.md`, applicable rules, module specs/plans and accepted decisions.
- Cover all seven gates: issue/scope, docs/architecture, correctness, security/isolation, design/scope, tests/CI, and branch freshness/dependency order.
- Findings must be reproducible, severity-classified, anchored to an exact changed file/line, and state impact plus the requested fix/test. Do not raise speculative or duplicate blockers.
- Keep official review decisions and contributor requests in GitHub. Prefer inline comments for line-specific findings.
- Request fixes on the contributor's existing PR branch. Do not silently edit it, force-push, bypass CI, or self-merge. Formal review limitations must be stated honestly.
- Re-review the updated commit and verify fixes before approving. Merge only when all applicable gates pass, required CI is green, dependencies are satisfied, and merge authority is delegated.
- Books-specific mandatory checks include organization isolation, contracts-first/generated-client consistency, permission and plan-limit enforcement, migration/journal ordering, decimal quantity/money handling, English/Arabic parity and RTL, and the relevant test layers/screenshots.
