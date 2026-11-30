import { type ReceiptBillStatus } from "./constants.js";
/** Tax on a net amount at a basis-point rate, rounded half up. */
export declare function computeBillLineTax(netMinor: string, taxRateBps: number): bigint;
/**
 * The part of a receipt line's value that this bill takes out of GRNI: billed / accepted x receipt value.
 * Billing the whole accepted quantity carries exactly the receipt value, so a bill at the receipt price has no variance.
 */
export declare function computeMatchedValue(billedBaseQty: string, acceptedBaseQty: string, receiptValueMinor: string): bigint;
export interface BillTotalsLine {
    netMinor: string;
    taxRateBps: number;
    matchedValueMinor?: string;
}
/** Header totals. Tax is rounded per line. Variance = invoiced goods - received goods (positive means we pay more than we booked). */
export declare function computeBillTotals(lines: readonly BillTotalsLine[]): {
    subtotal: bigint;
    tax: bigint;
    total: bigint;
    matched: bigint;
    variance: bigint;
};
/** Billed state of one receipt from its accepted and posted-billed base quantities per line. */
export declare function deriveReceiptBillStatus(receiptStatus: "DRAFT" | "POSTED" | "REVERSED", lines: readonly {
    acceptedBaseQty: string;
    billedBaseQty: string;
}[]): ReceiptBillStatus;
export declare const isReceiptBillStatus: (v: string) => v is ReceiptBillStatus;
//# sourceMappingURL=rules.d.ts.map