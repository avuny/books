# PROGRESS: accounting web

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 draft, 2026-11-29 |
| Current phase | none (waiting on owner decisions D1 to D7 or his go-ahead on the defaults) |
| Tasks done | 0 / 6 phases |

Resume protocol: read `AGENTS.md`, README, SPEC sections 2 to 5 and 9, then your phase in IMPLEMENTATION-PLAN.md, then this file. Tick a task only when its done condition is true and evidence is in the Verification log. Never silently edit SPEC; log deviations.
Legend: `[ ]` todo, `[~]` in progress, `[x]` done, `[!]` blocked

## Next action
> Owner confirms the defaults in SPEC section 9 (or changes them). Then **W0**.

## Status board
| Phase | Title | Backend tasks | Status |
|---|---|---|---|
| W0 | Foundations | none | [ ] |
| W1 | Chart and mappings | none | [ ] |
| W2 | Journals | B1, B4 | [ ] |
| W3 | Periods and opening balances | B2, B3 | [ ] |
| W4 | Reports | B5, B6, B8 | [ ] |
| W5 | Hardening | B7 (if D5), B9 | [ ] |

## Decision log
Gate rule: D2, D3 (server block), D4, D5 and D6 change posting authority or close behavior. They stay open until the owner answers; do not build them on a default.
| ID | Decision (default) | Status |
|---|---|---|
| D1 | One `read:accounting` for all | default |
| D2 | `create:accounting` still covers posting | default |
| D3 | Manual journals to control accounts: client side hint only | default (today allowed, verified) |
| D4 | No reopen of a closed period | default |
| D5 | Earnings stay computed, no year end entry | default |
| D6 | Posting does not require a period | default |
| D7 | Latin digits in Arabic | default |

## Deviations
None.

## Verification log
- 2026-11-29: backend facts in SPEC 2.1 read from dev ce8ea90 (route files, `schemas.ts`, services, web routes folder). Not run: nothing was built or executed for this spec.
