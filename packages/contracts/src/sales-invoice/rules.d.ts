/**
 * Pure sales invoice rules shared by the API and the web app. Quantities are decimal strings (at most 6 decimals);
 * amounts are integer minor units.
 */
import { type SalesInvoicePaymentStatus } from "./constants.js";
/** Tax on a net amount at a basis-point rate, rounded half up. */
export declare function computeInvoiceLineTax(netMinor: string, taxRateBps: number): bigint;
/**
 * The share of an order line amount that an invoiced base quantity carries: amount x invoiced / ordered, rounded half up.
 * Invoicing the whole ordered quantity carries exactly the order line amount.
 */
export declare function prorateAmount(amountMinor: string, invoicedBaseQty: string, orderedBaseQty: string): bigint;
export interface InvoiceTotalsLine {
    netMinor: string;
    discountMinor: string;
    taxRateBps: number;
}
/** Header totals. Tax is rounded per line. `gross` is net plus discount (revenue before discount). */
export declare function computeInvoiceTotals(lines: readonly InvoiceTotalsLine[]): {
    subtotal: bigint;
    discount: bigint;
    gross: bigint;
    tax: bigint;
    total: bigint;
};
/** Paid state from the invoice total and what posted payments applied. */
export declare function derivePaymentStatus(totalMinor: string, paidMinor: string): SalesInvoicePaymentStatus;
export declare const isSalesInvoicePaymentStatus: (v: string) => v is SalesInvoicePaymentStatus;
//# sourceMappingURL=rules.d.ts.map