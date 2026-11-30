import { addDecimal, compareDecimal, negateDecimal } from "./rules.js";
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/**
 * Splits an outbound quantity across batches, one line per batch touched.
 * FIFO: oldest received first. FEFO: soonest expiry first (no expiry last), then oldest received.
 * Batches that are not issuable or have nothing available are skipped. When the batches cannot cover
 * the quantity nothing is allocated and `short` says how much is missing (negative stock is blocked
 * for batch-tracked items).
 */
export function allocateBatches(quantity, batches, strategy) {
    const usable = batches
        .filter((b) => b.issuable && compareDecimal(b.available, "0") > 0)
        .sort((a, b) => {
        if (strategy === "fefo") {
            if (a.expiresOn !== b.expiresOn) {
                if (a.expiresOn === null)
                    return 1;
                if (b.expiresOn === null)
                    return -1;
                return cmp(a.expiresOn, b.expiresOn);
            }
        }
        return cmp(a.receivedAt, b.receivedAt) || cmp(a.batchId, b.batchId);
    });
    let left = quantity;
    const lines = [];
    for (const b of usable) {
        if (compareDecimal(left, "0") <= 0)
            break;
        const take = compareDecimal(b.available, left) < 0 ? b.available : left;
        lines.push({ batchId: b.batchId, quantity: take });
        left = addDecimal(left, negateDecimal(take));
    }
    if (compareDecimal(left, "0") > 0)
        return { ok: false, short: left };
    return { ok: true, lines };
}
