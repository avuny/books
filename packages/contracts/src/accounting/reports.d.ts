import type { BalanceSheetResponse, ProfitAndLossResponse, TrialBalanceResponse } from "./schemas.js";
import type { AccountNormalBalance, AccountType } from "./constants.js";
/**
 * Pure report builders. The API reads posted journal lines, sums them per account and hands the
 * sums here; nothing in this file knows about the database. There is no stored balance anywhere:
 * every figure is derived from journal lines each time.
 */
export interface ReportAccount {
    id: string;
    code: string;
    name: string;
    type: AccountType;
    normalBalance: AccountNormalBalance;
    parentId: string | null;
    systemKey: string | null;
    allowPosting: boolean;
}
export interface AccountTotals {
    debit: bigint;
    credit: bigint;
}
/** Sum of the posted (and reversed-original) journal lines per account id. */
export type TotalsByAccount = ReadonlyMap<string, AccountTotals>;
export type TrialBalanceBody = Omit<TrialBalanceResponse, "asOf" | "currency">;
/**
 * One row per account that carries a balance (and, with `includeZero`, per postable account). Each
 * balance lands in the debit or credit column by its sign, so a debit-normal account that went
 * credit shows on the credit side. Parents are rolled up into `groups` for display only: the totals
 * come from `rows`, so no amount is ever counted through both a child and its parent.
 */
export declare function buildTrialBalance(accounts: readonly ReportAccount[], totals: TotalsByAccount, options?: {
    includeZero?: boolean;
}): TrialBalanceBody;
export type ProfitAndLossBody = Omit<ProfitAndLossResponse, "from" | "to" | "currency">;
/**
 * Revenue accounts contribute credit minus debit, so Sales Returns and Discounts (debit-normal
 * revenue) come out negative and reduce Net Revenue. Expense accounts contribute debit minus credit
 * as positive costs. Everything under the Cost of Goods Sold group is cost of sales; every other
 * expense is an operating expense.
 */
export declare function buildProfitAndLoss(accounts: readonly ReportAccount[], totals: TotalsByAccount): ProfitAndLossBody;
export type BalanceSheetBody = Omit<BalanceSheetResponse, "asOf" | "currency">;
/**
 * Assets count debit minus credit (Accumulated Depreciation, credit-normal, comes out negative);
 * liabilities and equity count credit minus debit (Owner's Drawings comes out negative).
 * Current-period earnings are computed from the revenue and expense accounts; nothing is posted to
 * make the sheet balance, so `isBalanced` is a real check of the books.
 */
export declare function buildBalanceSheet(accounts: readonly ReportAccount[], totals: TotalsByAccount): BalanceSheetBody;
//# sourceMappingURL=reports.d.ts.map