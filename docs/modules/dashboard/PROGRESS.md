# PROGRESS: dashboard

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 draft, 2026-11-29 |
| Last updated | 2026-11-29 |
| Current phase | none (waiting on owner decisions) |
| Tasks done | 0 / 6 phases |

Resume protocol: 1) read AGENTS.md files, README, SPEC sections 4 to 6 and 12, then your phase in IMPLEMENTATION-PLAN.md. 2) read this file. 3) continue at Next action. Tick a task only when its "done when" is true and evidence is in the Verification log. Never silently edit SPEC; log deviations.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked

## Next action
> Owner answers SPEC section 12 (or accepts the recommended defaults). Then **P0-01**.

## Status board
| Phase | Title | Gate | Status |
|---|---|---|---|
| 0 | Decisions and source discovery | decisions logged | [ ] |
| 1 | Contracts and server skeleton | AC1, 6, 7 | [ ] |
| 2 | Money widgets | AC3, 4, 8, 10, 11 | [ ] |
| 3 | Receivables, attention, stock, activity | AC2, 5 | [ ] |
| 4 | Web | AC9 | [ ] |
| 5 | Hardening | SPEC 10 | [ ] |

## Tasks
| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Record sources for W1 to W14 | file and function per widget | [ ] |
| P0-02 | Cash and inventory account mapping keys | keys recorded | [ ] |
| P0-03 | AR and AP aging bucket shape | recorded | [ ] |
| P0-04 | Entitlement error for a module that is off | recorded | [ ] |
| P0-05 | Chart tokens, positive and negative | recorded or added | [ ] |

## Decision log
| ID | Decision (default applied) | Status | Owner response |
|---|---|---|---|
| D1 | Layout from screenshot 4, polish from the dark ones | default | |
| D2 | No AI panels in v1 | default | |
| D3 | No `read:dashboard` permission | default | |
| D4 | Calendar year, no fiscal year setting | default | |
| D5 | Latin digits in Arabic | default | |
| D6 | Stock value only for `read:accounting` | default | |

## Deviations
None.

## Verification log
