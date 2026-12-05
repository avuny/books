## Linked issue and parent tracker

Refs #ISSUE_NUMBER

Parent tracker(s):
- #...

## Change type

- [ ] Feature / implementation
- [ ] Bug fix
- [ ] Documentation / planning
- [ ] Refactor
- [ ] Migration / data change
- [ ] CI / tooling

## Summary

What changed and why?

## Scope

### Included
- ...

### Explicitly not included
- ...

## Requirements and architecture

- SPEC / architecture:
- IMPLEMENTATION-PLAN phase/task:
- Domain/source-of-truth owner:
- Existing implementation reused:
- Owner decisions or ADRs:

## Data, migrations and safety

- [ ] No schema/data migration.
- [ ] Migration SQL reviewed and contains only this change.
- [ ] Fresh database migration tested.
- [ ] Representative legacy/backfill fixture tested.
- [ ] Rollback/forward recovery and reconciliation documented.
- [ ] No committed migration rewritten or renumbered after merge.

Impact and evidence:
- ...

## Security and invariants

- [ ] Tenant/org isolation
- [ ] RBAC and server-side authorization
- [ ] Product entitlement / branch / warehouse / account / register scope
- [ ] Audit and sensitive data handling
- [ ] Idempotency / retries / concurrency / reversal
- [ ] Accounting, stock and subledger reconciliation
- [ ] Not applicable (explain)

## Tests and verification

| Command / test | Result | Notes |
|---|---|---|
| ... | pass / fail / not run | ... |

- [ ] Unit/service tests
- [ ] API/route integration and tenant isolation
- [ ] E2E and permission-denied journeys
- [ ] Typecheck / lint / codegen
- [ ] en/ar parity, RTL and accessibility
- [ ] Screenshots inspected where required
- [ ] CI checks green

Never claim a test passed unless it was run. Explain every required check not run.

## Documentation and handoff

- [ ] SPEC updated when requirements changed
- [ ] IMPLEMENTATION-PLAN updated when phase/dependency changed
- [ ] PROGRESS updated with exact evidence and next action
- [ ] TEST-PLAN updated
- [ ] Package TODO files updated per AGENTS
- [ ] docs/features/REGISTRY.md and trackers updated when status changed
- [ ] Issue checklist updated; PR link recorded
- [ ] Handoff notes allow a new contributor to resume without chat history

## Reviewer notes

Important files/paths, tricky behavior, risks and recommended review order.

## Final status

- [ ] Ready for independent review
- [ ] No production release performed by this PR
- [ ] Issue is not marked Done until merge and all Definition of Done criteria pass
