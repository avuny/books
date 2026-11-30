/** Pure vendor payment rules shared by the API and the web app. Amounts are integer minor units. */
import type { BillPaymentStatus } from "./constants.js";
export declare function computeOutstanding(totalMinor: string, paidMinor: string): bigint;
export declare function deriveBillPaymentStatus(billStatus: "DRAFT" | "POSTED" | "REVERSED", totalMinor: string, paidMinor: string): BillPaymentStatus | null;
export declare const sumAllocations: (allocations: readonly {
    amountMinor: string;
}[]) => bigint;
/** True when the bill is posted, not fully paid and past its due date on `today` (YYYY-MM-DD). */
export declare const isOverdue: (dueDate: string, outstandingMinor: string, today: string) => boolean;
//# sourceMappingURL=rules.d.ts.map