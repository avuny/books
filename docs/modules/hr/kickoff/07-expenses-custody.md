# Kickoff: HR 07 Employee expenses, advances and loans

Paste into a fresh agent session. One module per session. This file is self-contained: it names every file to read.

```
You are implementing ONE module in the avuny/books monorepo: HR 07 Employee expenses, advances and loans.

Read these first and nothing else upfront:
1. AGENTS.md and .agents/workflows/new-module.md
2. docs/modules/hr/SPEC.md (shared rules H1 to H14)
3. docs/modules/hr/expenses/SPEC.md
4. docs/modules/hr/PROGRESS.md (resume from "Next action"), then this module's PROGRESS.md if it exists
5. docs/modules/hr/NAV.md (sidebar, routes, permission keys for your module)
6. docs/modules/saas-architecture/FEATURES-SPEC.md sections 3, 6 and 7 (feature switch rules)

Gate before you start:
- docs/modules/hr/DECISIONS.md must show every decision listed in your module spec section 9 as decided by Khaled. If any is open, do only the P0 work: repository checks and a decision request, then stop.
- Confirm dev is green and that the modules this one depends on (employee (hard), payroll (soft: reimburse through payroll), accounting (soft), attachments (soft: receipts).) are merged. If not, stop and report.
- Phase 2 modules start only after the previous phase gate in docs/modules/hr/PROGRESS.md is ticked.

Scope: only this module. The SPEC wins over any plan. Log deviations in PROGRESS. Do not touch other modules' tables or services, use their services. No statutory figure goes into code or tests as truth. No production writes, no deploy, no main.

Workflow: branch hr/expenses-custody-p1 off dev. Contracts, then db migration (append-only, check the journal for the next free number and the when ordering), server, pnpm codegen and pnpm api:generate, RBAC, routes with integration tests, web with en and ar, e2e with inspected screenshots, product module gate wiring and canDisable. Small conventional commits. Run typecheck, lint, unit, int and e2e before the PR. Open a PR into dev. Do not merge it yourself unless the standing review rules say so.

End of session: update this module's PROGRESS.md (evidence for every ticked task, next action) and docs/modules/hr/PROGRESS.md, then push.
```
