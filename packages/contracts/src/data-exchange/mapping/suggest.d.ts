import type { MappingRule, TargetField } from "./schema.js";
export declare const SUGGEST_FUZZY_THRESHOLD = 0.75;
/** Matches at or above this are applied without a click. */
export declare const AUTO_CONFIRM_CONFIDENCE = 90;
export interface SuggestOptions {
    /** Verified header names per target for a source profile (QuickBooks, Zoho, Odoo): confidence 95. */
    profileNames?: Record<string, string[]>;
}
export interface Suggestion {
    rule: MappingRule;
    header: string;
    /** More than one destination scored the same for this column. */
    tied: boolean;
}
/** Confidence of one header against one destination. 0 when it does not match. */
export declare function scoreHeader(header: string, target: TargetField, opts?: SuggestOptions): number;
/**
 * Deterministic auto mapping: best score first, ties broken by destination order then column order.
 * One column maps to at most one destination and the other way round. Importable targets only.
 * A column that two destinations match equally is capped at 60 and needs the user's click.
 */
export declare function suggestMapping(headers: readonly string[], targets: readonly TargetField[], opts?: SuggestOptions): Suggestion[];
//# sourceMappingURL=suggest.d.ts.map