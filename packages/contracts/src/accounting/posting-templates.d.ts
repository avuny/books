import { type AccountMappingKey, type AccountingSourceType } from "./constants.js";
import { AccountingErrorCode } from "./errors.js";
import type { PostBusinessEventInput } from "./schemas.js";
/**
 * How each business event hits the books. A template names mapping KEYS, never accounts: the service
 * resolves each key to the organization's mapped account, then runs the ordinary journal checks.
 * Pure and exhaustive over PostBusinessEventInput (the compiler flags a new event without a template).
 */
export interface PostingTemplateLine {
    mappingKey: AccountMappingKey;
    side: "debit" | "credit";
    amount: bigint;
}
export interface PostingTemplate {
    sourceType: AccountingSourceType;
    description: string;
    lines: PostingTemplateLine[];
}
export type PostingTemplateResult = {
    ok: true;
    template: PostingTemplate;
} | {
    ok: false;
    error: typeof AccountingErrorCode.ACCOUNTING_INVALID_AMOUNT;
    msg: string;
};
/** Dr Inventory, Cr Opening Balance Equity: opening stock is a starting position, not a purchase or a sale. */
export declare function buildInventoryOpeningTemplate(amount: bigint): PostingTemplateLine[];
export declare function buildPostingTemplate(event: PostBusinessEventInput): PostingTemplateResult;
//# sourceMappingURL=posting-templates.d.ts.map