# Tax kickoff prompts

Paste one into a fresh session. Start only after the owner is assigned (D-TAX-1). Docs-only decisions stay with Khaled.

## Prompt A: tax module core (phases T0 to T4)
You are building the core `tax` product module in avuny/books. Read in order: AGENTS.md, docs/modules/tax/README.md, SPEC.md, ACCOUNTING.md, REGISTRY.md, IMPLEMENTATION-PLAN.md, DECISIONS.md, docs/modules/crm (structure reference), packages/contracts/src/modules/registry.ts and product-modules.ts. Do Phase 0 first and record findings in PROGRESS.md. Then T1 (pure calculator and property tests), T2, T3, T4. Rules: bigint minor units, organization currency only, no statutory figure in code or tests except named TEST fixtures, effective-dated rows immutable once used, sign-off separate permission, append-only migrations (check the journal and `when` order), Workers subrequest limit, tenant isolation tests, en and ar copy, inspected screenshots for UI, never claim UI done without them. Branch tax/core-p1 off dev, one phase per PR, green CI before merge to dev. Do not merge to main. No production writes.

## Prompt B: accounting changes (T5) and Egypt seed (T6)
Prerequisite: Prompt A phases T1 to T3 on dev. Implement ACCOUNTING.md sections 1 to 2 (new mapping keys with enum migration, default accounts, `taxLines` event input, templates, legacy `taxMinor` path unchanged and golden-tested) and SEED-EGYPT.md as DRAFT data with no rates entered. Do not enter statutory figures.

## Prompt C: consumer adoption (one module per session, M1 to M8)
Prerequisite: A and B on dev. Pick one step from IMPLEMENTATION-PLAN.md section 3 (start with M1 sales invoice). Follow the common steps and the test list exactly. Posted documents are never rewritten. Copy existing posting and reversal tests as golden tests before changing code. Report the golden test result in the PR.
