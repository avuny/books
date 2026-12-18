/**
 * Accounting module barrel. Containers are the entry points for routes;
 * views and forms are exported for reuse and testing.
 *
 * Screens:
 * - Chart of accounts: `AccountsContainer` (list) + `AccountDetailContainer`
 * - Cash & bank: `BankingContainer` (list; detail is `AccountDetailContainer`)
 * - Journal entries: `JournalListContainer` + `JournalDetailContainer`
 * - Financial reports: `ReportsContainer`
 * - Creation (online-only): `JournalCreateContainer`, `AccountCreateContainer`
 */
export * from './accounting-api';
export * from './types';
export { AccountsContainer } from './list/accounts-container';
export { AccountsView } from './list/accounts-view';
export type { AccountsCopy, AccountsViewProps, ChartRow } from './list/accounts-view';
export { BankingContainer } from './list/banking-container';
export { BankingView } from './list/banking-view';
export type {
  BankingCopy,
  BankingRow,
  BankingViewProps,
} from './list/banking-view';
export { JournalListContainer } from './list/journal-list-container';
export { JournalListView } from './list/journal-list-view';
export type {
  JournalListCopy,
  JournalListRow,
  JournalListViewProps,
} from './list/journal-list-view';
export { AccountDetailContainer } from './details/account-detail-container';
export { AccountDetailView } from './details/account-detail-view';
export type {
  AccountChildRow,
  AccountDetailCopy,
  AccountDetailViewProps,
  AccountLedgerRow,
} from './details/account-detail-view';
export { JournalDetailContainer } from './details/journal-detail-container';
export { JournalDetailView } from './details/journal-detail-view';
export type {
  JournalDetailCopy,
  JournalDetailLine,
  JournalDetailViewProps,
} from './details/journal-detail-view';
export { ReportsContainer } from './reports/reports-container';
export { ReportsView } from './reports/reports-view';
export type {
  ReportId,
  ReportSectionView,
  ReportsCopy,
  ReportsViewProps,
} from './reports/reports-view';
export { JournalCreateContainer } from './forms/journal-create-container';
export { JournalCreateForm } from './forms/journal-create-form';
export type {
  JournalCreateCopy,
  JournalCreateFormProps,
} from './forms/journal-create-form';
export { buildJournalEntryInput } from './lib/journal-draft';
export type { JournalDraft, JournalLineDraft } from './lib/journal-draft';
export { AccountCreateContainer } from './forms/account-create-container';
export { AccountCreateForm } from './forms/account-create-form';
export type {
  AccountCreateCopy,
  AccountCreateFormProps,
} from './forms/account-create-form';
export { buildAccountInput } from './lib/account-draft';
export type { AccountDraft } from './lib/account-draft';
export {
  balanceForAccount,
  buildAccountTree,
  cashAndBankAccounts,
  flattenTree,
  isInSubtree,
  subtreeBalance,
} from './lib/account-tree';
export type { AccountById, AccountTreeNode } from './lib/account-tree';
export {
  formatAccountingMoney,
  fractionDigitsForCurrency,
  parseMajorToMinor,
  sumMinor,
  trialBalanceSigned,
} from './lib/money';
