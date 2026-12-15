# Tax module (core)

Status: Proposed, docs only, no code, owner Avuny-Bot-008 (Khaled, 2026-12-03 00:52, D-TAX-1).

One core product module, `tax`, used by every module that computes or posts tax: sales, purchasing, POS later, HR payroll income tax and withholding, expenses. It owns tax codes, groups, rates, effective-dated rules, the calculator, and the tax posting inputs. Other modules never hold a rate of their own.

| File | Contents |
|---|---|
| [`SPEC.md`](SPEC.md) | Scope, what exists today and what is replaced, data model, calculator, rounding, inclusive and exclusive, withholding, effective dating, snapshots, integration contracts, rules T1 to T16 |
| [`ACCOUNTING.md`](ACCOUNTING.md) | Posting through accounting: mapping keys, templates, reversal |
| [`REGISTRY.md`](REGISTRY.md) | Exact registry files and entries: product module, sidebar, permissions, events, gate |
| [`SEED-EGYPT.md`](SEED-EGYPT.md) | Egypt seed data structure. Every rate is a draft until signed off |
| [`CLASSIFICATION.md`](CLASSIFICATION.md) | Classification source and precedence, the named failures that stop a sale, and the Egypt-profile receipt checklist (#1041) |
| [`IMPLEMENTATION-PLAN.md`](IMPLEMENTATION-PLAN.md) | Phases, including per-module adoption order |
| [`PROGRESS.md`](PROGRESS.md), [`TEST-PLAN.md`](TEST-PLAN.md), [`DECISIONS.md`](DECISIONS.md) | Tracking, tests, open owner decisions |
| [`KICKOFF-PROMPTS.md`](KICKOFF-PROMPTS.md) | Self-contained kickoff prompts per phase group |

## Dependencies
`core`, `accounting` (posting), and the currency module owned by Bot-002 (amounts are organization-currency minor units now, currency-aware later, not designed here).
