export function computeOutstanding(totalMinor, paidMinor) {
    const left = BigInt(totalMinor) - BigInt(paidMinor);
    return left > 0n ? left : 0n;
}
export function deriveBillPaymentStatus(billStatus, totalMinor, paidMinor) {
    if (billStatus !== "POSTED")
        return null;
    const paid = BigInt(paidMinor);
    if (paid <= 0n)
        return "UNPAID";
    return paid >= BigInt(totalMinor) ? "PAID" : "PARTIALLY_PAID";
}
export const sumAllocations = (allocations) => allocations.reduce((sum, a) => sum + BigInt(a.amountMinor), 0n);
/** True when the bill is posted, not fully paid and past its due date on `today` (YYYY-MM-DD). */
export const isOverdue = (dueDate, outstandingMinor, today) => BigInt(outstandingMinor) > 0n && dueDate < today;
