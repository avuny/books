import { type AccountNormalBalance } from "./constants.js";
import { AccountingErrorCode } from "./errors.js";
/**
 * Pure accounting rules: money in integer minor units, journal line validation, dates.
 * No I/O. Every amount is a BigInt here; JavaScript floats never touch money.
 */
/** Parses a wire amount ("500000") into minor units. Returns null for anything that is not 1 to 15 digits. */
export declare function parseMinorAmount(value: string): bigint | null;
/** A stored line is a JS number in the database; this is the only place that narrows a BigInt to one. */
export declare function minorToStorage(value: bigint): number;
export declare function currencyMinorUnitExponent(currency: string): number;
/**
 * Value of a stock line in minor units: quantity x unit cost, rounded half up.
 * `quantity` is a decimal string in the item's base unit, `unitCost` a decimal string in the
 * currency's major units (up to 6 decimals), so a per-gram cost like "0.033333" survives.
 * Returns null when either input is malformed or the result does not fit a stored amount.
 */
export declare function computeLineValueMinor(quantity: string, unitCost: string, exponent: number): bigint | null;
/** Debit-normal accounts grow with debits, credit-normal ones with credits. */
export declare function signedBalance(normal: AccountNormalBalance, debit: bigint, credit: bigint): bigint;
/** True for a real calendar date written YYYY-MM-DD (no 2026-02-30). */
export declare function isIsoDate(value: string): boolean;
/** The calendar date an instant falls on in the organization's time zone, as YYYY-MM-DD. */
export declare function toBusinessDate(instant: string, timeZone: string): string;
/** Today's date (YYYY-MM-DD) in the organization's time zone. */
export declare function businessToday(timeZone: string, now?: Date): string;
export interface JournalLineCandidate {
    accountId: string;
    debit: string;
    credit: string;
    description?: string | null;
}
export interface CheckedJournalLine {
    accountId: string;
    debit: bigint;
    credit: bigint;
    description: string | null;
}
export type JournalLinesCheck = {
    ok: true;
    lines: CheckedJournalLine[];
    totalDebit: bigint;
    totalCredit: bigint;
} | {
    ok: false;
    error: typeof AccountingErrorCode.JOURNAL_ENTRY_INVALID_LINE | typeof AccountingErrorCode.ACCOUNTING_INVALID_AMOUNT | typeof AccountingErrorCode.JOURNAL_ENTRY_UNBALANCED;
    msg: string;
};
/**
 * The structural rules of a journal entry, before any database lookup:
 * at least two lines, valid non-negative integer amounts, exactly one positive side per line,
 * and total debits equal to total credits (compared as BigInt).
 */
export declare function checkJournalLines(lines: readonly JournalLineCandidate[]): JournalLinesCheck;
/** "JE-000042" from a sequence number. */
export declare function formatJournalEntryNumber(sequence: number, prefix?: string, pad?: number): string;
//# sourceMappingURL=rules.d.ts.map