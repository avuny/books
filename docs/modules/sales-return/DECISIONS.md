# Sales return decisions

Owner decisions that shape or block this module. Nothing here is decided until Khaled answers, and an answer is recorded here with its date and its source, the same way `docs/decisions/DECISIONS-ANSWERS-2026-12-01.md` records the answer sheet.

## D-SR-1. Returns against a weighted-average delivery. OPEN.

Status: open, 2026-12-08. Affects: every sales return in a WAC-costed organization.

What happens today: a WAC delivery writes no per-layer allocations, so a return line has nothing to name and the create call fails closed with `SALES_RETURN_ALLOCATION_UNAVAILABLE` (409). The return is not saved and nothing is posted. FIFO organizations are unaffected. The engine-side reason is in SPEC R15a: only the FIFO branch of R15 is implemented.

Why it is not a build decision: valuing a WAC return means choosing what the returned units leave the inventory at, and that choice moves cost between cost of sales and inventory value in the period it lands. It is a costing policy question, so the module refuses rather than picking one.

The question as put to the owner: refuse WAC returns, or let a WAC return inherit the delivery line's unit cost. It is with him as of 2026-12-07 and is not raised again here until he answers.

Options:
- A) Refuse WAC returns. A WAC organization cannot take a sales return, the refusal stays, and the message names the reason. This is what ships today.
- B) Let a WAC return inherit the delivery line's unit cost. That is a costing change and lands as its own record and its own change; this module implements it after.

Do: A needs nothing further and this record stays as the explanation. B is a costing change, not a docs change, and does not start from here.
