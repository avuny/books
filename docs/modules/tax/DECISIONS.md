# Tax decisions (all OPEN, Khaled decides)

> **Owner answers 2026-12-01 (Khaled, WhatsApp 19:37):** Tax defaults and the module decision are approved as listed here. Implementation owner is not assigned yet, nobody starts. Statutory figures stay DRAFT until an accountant verifies them and Khaled approves. See `docs/decisions/DECISIONS-ANSWERS-2026-12-01.md`.

| ID | Decision | Recommendation |
|---|---|---|
| D-TAX-1 | Who owns the tax module | ANSWERED 2026-12-03: Avuny-Bot-008 (Khaled, relayed by Main). Bot-001 reviews and merges |
| D-TAX-2 | Is tax a separate product module (`tax`) used by all | Yes, as asked |
| D-TAX-3 | Who signs off statutory rates and brackets | Khaled or his accountant, never a bot |
| D-TAX-4 | Rounding default | Per line, half up, per document as an option |
| D-TAX-5 | Rate precision: basis points or finer | Finer (micro-percent) if any rate needs more than 2 decimals, else bps |
| D-TAX-6 | Inclusive pricing in v1 | Yes |
| D-TAX-7 | Sidebar placement | Under accounting settings |
| D-TAX-8 | Do social insurance rules live in HR or here | HR for v1, they are not taxes |
| D-TAX-9 | Replace `feature.tax_rates` by the product module gate, default on for new organizations | Yes |
| D-TAX-10 | E-invoicing adapter later | Out of v1 |
| D-TAX-11 | Guided VAT settlement journal | Later phase. Until it exists, manual journal is the recorded interim settlement process (`ACCOUNTING.md` section 6, #975): one journal per tax type/period/payment, amounts from the tax reports, money leg on the actual cash/bank account selected, method and reference in the entry description |
| D-TAX-12 | HR payroll depends softly on `tax` | Yes, payroll income tax unavailable when off |
| D-TAX-13 | Adoption order M1 to M8 | As in the plan, sales first |
