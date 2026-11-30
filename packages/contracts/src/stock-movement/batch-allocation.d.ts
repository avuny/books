/** A batch with stock at one location, as the allocator sees it. */
export type AllocatableBatch = {
    batchId: string;
    /** On hand minus reserved, a positive decimal string, in the item's base unit. */
    available: string;
    /** YYYY-MM-DD, null when the batch has no expiry. */
    expiresOn: string | null;
    /** Receipt order tie-break: the batch's creation time (ISO) or any sortable stamp. */
    receivedAt: string;
    /** Only "active" (or the equivalent open status) batches may be issued from. */
    issuable: boolean;
};
export type BatchAllocationStrategy = "fifo" | "fefo";
export type BatchAllocation = {
    ok: true;
    lines: {
        batchId: string;
        quantity: string;
    }[];
} | {
    ok: false;
    short: string;
};
/**
 * Splits an outbound quantity across batches, one line per batch touched.
 * FIFO: oldest received first. FEFO: soonest expiry first (no expiry last), then oldest received.
 * Batches that are not issuable or have nothing available are skipped. When the batches cannot cover
 * the quantity nothing is allocated and `short` says how much is missing (negative stock is blocked
 * for batch-tracked items).
 */
export declare function allocateBatches(quantity: string, batches: readonly AllocatableBatch[], strategy: BatchAllocationStrategy): BatchAllocation;
//# sourceMappingURL=batch-allocation.d.ts.map