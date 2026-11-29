# Supplier credit note: specification (DRAFT for review)

Refs #97. Follows the purchase return spec (#192) and PR A (#206). Nothing here is built yet.

## 1. Purpose
A posted purchase return against a BILLED line leaves GRNI with a debit ("returned, credit note pending"). The supplier credit note is the document that debits AP for what the supplier agrees to credit, clears that GRNI debit, books any price difference to PPV, and reverses input tax.

## 2. Journal (supplier_credit_note event)
For a credit note of credit value C (net of tax), tax T, linked to returns with engine cost E:
- Dr Accounts Payable: C + T
- Cr GRNI: E
- Cr PPV when C > E, Dr PPV when C < E: |C - E|
- Cr Input Tax: T

## 3. Document
- Header: number `SCN-000001`, supplier, receipt, credit note date, supplier credit note reference (unique per supplier), reason, status DRAFT/POSTED/REVERSED, totals.
- Lines: one per BILLED purchase return line (POSTED return only). Fields: credit quantity (<= returned billed quantity not yet credited), credit unit value, tax rate (taken from the original purchase order line, like vendor bills), engine cost E (copied from the return line, pro rata for partial quantity).
- A credit note covers returns of one receipt and one supplier.

## 4. Rules
- CN1. Only POSTED returns, only lines with against = BILLED.
- CN2. Credited quantity per return line cannot exceed its returned quantity (sum over POSTED credit notes).
- CN3. Credit value may differ from engine cost (the difference goes to PPV). It may not exceed the billed value of the quantity (bill line matched value, pro rata) unless the user confirms a gain (PROPOSED: refuse, keep it simple).
- CN4. Post is one transaction: lock receipt lines, re-check CN2, post the journal, mark POSTED.
- CN5. Reverse: reverses the journal, status REVERSED, quantities become creditable again.
- CN6. Return reverse is blocked while a POSTED credit note references it (`PURCHASE_RETURN_HAS_DOWNSTREAM`).
- CN7. UNBILLED return lines never get a credit note (they have no AP).

## 5. Reporting (behavior changes to review)
- AP control balance: posted bills minus posted payments minus POSTED credit notes. The reconciliation and AP aging must subtract credit notes (open question Q1).
- GRNI reconciliation (PR24): add the GRNI credit of POSTED credit notes.
- Supplier statement lists credit notes.

## 6. Open questions for the owner
- Q1. Settlement: should a credit note reduce a specific bill's outstanding (allocation, like payments), or only reduce supplier AP in general? PROPOSED: allocate to the bill(s) that billed the goods, so aging stays per bill. This is the larger build.
- Q2. Refund: if the bill is already paid, the credit note creates a supplier balance. PROPOSED: out of scope now, show it as a negative outstanding (a debit balance) and handle refund or offset later.
- Q3. Tax: use the purchase order line rate (PROPOSED), or let the user type the tax on the credit note?
- Q4. CN3 cap on credit value (PROPOSED: refuse above billed value).

## 7. Build plan
PR B1: tables, module, event, tests (real DB: journal, GRNI net to zero, over-credit refused, rollback). PR B2: AP reconciliation, aging and statement changes (Q1). UI after.
