import type { PaymentTermMethod } from "./constants.js";
/** Due date for a document dated `invoiceDate` (SPEC 7.4). Pure and runtime-agnostic. */
export declare function computeDueDate(invoiceDate: string, term: {
    method: PaymentTermMethod;
    days: number;
}): string;
//# sourceMappingURL=rules.d.ts.map