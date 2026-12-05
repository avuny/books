# Repository Audit — <Initiative>

| | |
|---|---|
| Repository | owner/repo |
| Base branch / commit | dev / SHA |
| Audit date | YYYY-MM-DD |
| Request / initiative issue | #... |
| Auditor | ... |
| Status | draft / reviewed |

## 1. Request and scope

### User problem
...

### Expected outcome
...

### Scope candidates
- ...

### Explicit non-goals
- ...

## 2. Repository instructions and conventions

| Instruction / workflow | Path | Exists? | Applies to | Finding / gap |
|---|---|---|---|---|
| Root AGENTS | AGENTS.md | yes/no | all | ... |
| Nested AGENTS | ... | yes/no | package | ... |
| Skills | .agents/skills | ... | ... | ... |
| Rules | .agents/rules | ... | ... | ... |
| Workflows | .agents/workflows | ... | ... | ... |
| GitHub templates | .github | ... | ... | ... |
| CI | .github/workflows | ... | ... | ... |

## 3. Existing documentation map

| Area | SPEC / architecture | Plan | Progress | Tests | Registry / ADR | Status |
|---|---|---|---|---|---|---|
| ... | ... | ... | ... | ... | ... | ... |

## 4. Current implementation evidence

| Capability | Implemented behavior | Evidence (path/symbol/test/migration) | State | Missing / discrepancy |
|---|---|---|---|---|
| Domain/source ownership | ... | ... | implemented / partial / planned / in progress / blocked / unknown | ... |
| Contracts / API | ... | ... | ... | ... |
| Services / repositories | ... | ... | ... | ... |
| DB / migrations / seeds | ... | ... | ... | ... |
| UI / platforms | ... | ... | ... | ... |
| Jobs / providers / integrations | ... | ... | ... | ... |
| Permissions / tenancy / scopes | ... | ... | ... | ... |
| Tests / reconciliation | ... | ... | ... | ... |

## 5. Reusable existing work

| Existing module/service/component | Evidence | Reuse / extension approach | Owning issue / PR |
|---|---|---|---|
| ... | ... | ... | ... |

## 6. Active work and duplication check

| Issue / PR / branch | Owner / assignee | Scope | Relationship | Action |
|---|---|---|---|---|
| #... | ... | ... | same / dependency / conflict / unrelated | reuse / depend / coordinate / none |

## 7. Domain and dependency map

Describe authoritative source documents, shared capabilities, downstream consumers and boundaries. Include a graph if helpful.

## 8. Risks and migration review

| Risk | Evidence | Impact | Mitigation / gate | Owner decision? |
|---|---|---|---|---|
| ... | ... | ... | ... | yes/no |

Include tenant isolation, permission, idempotency, concurrency, immutability, financial/stock effects, backfill, legacy compatibility, rollout and rollback where relevant.

## 9. Owner decisions

| ID | Question | Recommended answer | Why | Blocks | Status / owner answer |
|---|---|---|---|---|---|
| D1 | ... | ... | ... | ... | open |

A recommendation is not approval. Do not guess money, legal/statutory, security, data-loss or release decisions.

## 10. Findings and next steps

### Confirmed findings
1. ...

### Unknowns / limits of audit
1. ...

### Recommended phase 0 and first unblocked tasks
1. ...

## 11. Evidence and verification log

| Date | Check | Command / source | Result |
|---|---|---|---|
| ... | ... | ... | ... |

Only record checks actually performed. Do not infer that docs or code were executed.
