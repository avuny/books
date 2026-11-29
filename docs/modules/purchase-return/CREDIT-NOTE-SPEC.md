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
- Lines: one per BILLED purchase return line (POSTED return only). Fields: credit quantity (<= returned billed quantity not yet credited), credit unit value, tax rate (taken from the original posted vendor bill line, Q3), engine cost E (copied from the return line, pro rata for partial quantity).
- A credit note covers returns of one receipt and one supplier.

## 4. Rules
- CN1. Only POSTED returns, only lines with against = BILLED.
- CN2. Credited quantity per return line cannot exceed its returned quantity (sum over POSTED credit notes).
- CN3. Credit value may differ from engine cost (the difference goes to PPV). Cumulative credit per bill line cannot exceed the billed value of that line (Q4).
- CN4. Post is one transaction: lock receipt lines, re-check CN2, post the journal, mark POSTED.
- CN5. Reverse: reverses the journal, status REVERSED, quantities become creditable again.
- CN6. Return reverse is blocked while a POSTED credit note references it (`PURCHASE_RETURN_HAS_DOWNSTREAM`).
- CN7. UNBILLED return lines never get a credit note (they have no AP).

## 5. Reporting (behavior changes to review)
- AP control balance: posted bills minus posted payments minus POSTED credit notes. The reconciliation and AP aging must subtract credit notes (open question Q1).
- GRNI reconciliation (PR24): add the GRNI credit of POSTED credit notes.
- Supplier statement lists credit notes.

## 6. Owner decisions (answered Nov 30, 12:37 AM, WhatsApp)
- Q1. YES. A credit note is allocated to the original bill (the bill that billed the returned goods), so aging stays per bill.
- Q2. YES. When the bill is already paid, the credit note creates an unapplied supplier credit (not a negative bill balance). Differs from the earlier proposal.
- Q3. Tax comes from the ORIGINAL POSTED VENDOR BILL LINE, not the purchase order line. Differs from the earlier proposal.
- Q4. YES. Over-crediting is prevented with a cumulative billed-value limit: credit value on all POSTED credit notes against a bill line cannot exceed the value that bill line billed (pro rata to the quantity).

Consequences for the design:
- A credit note line references the vendor bill line (and the return line). Tax rate and tax per unit come from that bill line.
- CN3 is the cumulative limit above, per bill line.
- Allocation: the credit note allocates up to the bill's outstanding (bill total minus payments minus earlier credit allocations). Any remainder is an unapplied supplier credit, kept on the credit note as `unapplied_amount`, visible in the supplier statement. Using that credit against later bills or refunding it is out of scope for now.
- AP control balance still equals posted bills minus posted payments minus POSTED credit notes (allocated plus unapplied).

## 7. Build plan
PR B1: tables, module, event, tests (real DB: journal, GRNI net to zero, over-credit refused, rollback). PR B2: AP reconciliation, aging and statement changes (Q1). UI after.
