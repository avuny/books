import type { WarehouseLocationPostingIntent } from "../warehouse-location/constants.js";
import { type BatchStatus, type ShelfLifeUnit } from "./constants.js";
import { BatchErrorCode as Err } from "./errors.js";
/** What the caller tells us about a batch. null and undefined both mean "not given". */
export type BatchSpec = {
    number: string;
    manufacturedOn?: string | null;
    expiresOn?: string | null;
    notes?: string | null;
    shelfLifeValue?: number | null;
    shelfLifeUnit?: ShelfLifeUnit | null;
};
export declare const normalizeBatchNumber: (n: string) => string;
/** Identity of a batch number inside an item: trimmed and case-insensitive (matches the unique index). */
export declare const batchNumberKey: (n: string) => string;
/** A real calendar day in YYYY-MM-DD form (rejects 2026-02-30, which a lenient parser would roll over). */
export declare const isRealDate: (d: string) => boolean;
/**
 * Calculates an expiration date from a manufacturing date and shelf life using real calendar arithmetic.
 * MONTH and YEAR clamp to the last day of the target month (e.g. 2024-01-31 + 1 month = 2024-02-29).
 */
export declare function addShelfLifeToDate(dateStr: string, value: number, unit: ShelfLifeUnit): string;
/**
 * Resolves shelf life and expiration date for batch creation using the business precedence rules:
 * Shelf life:
 *  1. Explicit shelf life on batch input
 *  2. Item default shelf life
 *  3. None
 * Expiry date:
 *  1. Explicit expiresOn
 *  2. Calculated from manufacturedOn + resolved shelf life
 *  3. Null
 */
export declare function resolveBatchShelfLifeAndExpiry(args: {
    spec: {
        manufacturedOn?: string | null;
        expiresOn?: string | null;
        shelfLifeValue?: number | null;
        shelfLifeUnit?: ShelfLifeUnit | null;
    };
    defaultShelfLife?: {
        value: number | null;
        unit: ShelfLifeUnit | null;
    } | null;
}): {
    shelfLifeValue: number | null;
    shelfLifeUnit: ShelfLifeUnit | null;
    expiresOn: string | null;
};
/** The first problem with one batch spec, or null. */
export declare function checkBatchSpec(spec: BatchSpec): Err | null;
/**
 * Collapses specs that name the same batch (same number, any letter case) into one.
 * Two specs may differ only by leaving a detail out; contradicting details are a conflict.
 * First occurrence order is kept.
 */
export declare function mergeBatchSpecs(specs: readonly BatchSpec[]): {
    ok: true;
    value: BatchSpec[];
} | {
    ok: false;
    error: Err;
};
/**
 * May stock of a batch in this status take part in a posting with this intent?
 * Receipts need available or quarantined, issues need available; moves and adjustments always work.
 */
export declare function batchAllowsIntent(status: BatchStatus, intent: WarehouseLocationPostingIntent): boolean;
//# sourceMappingURL=rules.d.ts.map