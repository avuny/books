# Proposal: importing historical (posted) documents

Status: proposal only. Nothing here is implemented. Needs owner approval before any work (gap G6).

## Problem
Migrating organizations want past invoices and bills so customer and vendor history, ageing and reports match their old system. Import today creates drafts only and opening balances through the opening balance service.

## Options
1. Opening balances only (current). Summary per party and account. No document history. Safe, already shipped.
2. Posted documents with a "historical" flag. Import creates invoices and bills already posted, with original numbers and dates, posting journals for the original date. Needs closed or locked period handling, tax rules, and no stock effect unless chosen.
3. Read-only archive. Store history as non-accounting records linked to parties. No ledger effect, no risk to books, limited reporting.

## Risks to settle first
- Double counting with opening balances (an invoice imported and also inside the opening balance).
- Posting into closed periods and fiscal locks.
- Document number collisions with the live sequences.
- Inventory and costing effects (coordinate with Bot-003).
- Tax and e-invoicing submission must never fire for historical documents.
- Reversal: how an admin undoes a wrong batch.

## Recommendation
Keep option 1 for now. If owners want history, build option 3 first, then option 2 behind an explicit per-job typed confirmation like the opening balance post, with a required cutover date and a rule that opening balances exclude documents before it.

## Decision needed from the owner
Which option, and whether historical documents may post into closed periods.
