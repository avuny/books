/**
 * Accounting types. Re-exported from contracts — never redefined here.
 * Sources: `packages/contracts/src/accounting/schemas.ts` (DTOs, list
 * queries/responses, report responses), `constants.ts` (enums) and
 * `reports.ts` (server-side report builders, not imported — the phone
 * renders the report responses the server returns, never rebuilds them).
 */
export type {
  AccountDto,
  AccountMappingDto,
  AccountType,
  AccountNormalBalance,
  AccountMappingKey,
  AccountingPeriodDto,
  AccountingPeriodStatus,
  BalanceSheetResponse,
  BalanceSheetSection,
  CreateAccountInput,
  CreateJournalEntryInput,
  GeneralLedgerLine,
  GeneralLedgerResponse,
  JournalEntryDto,
  JournalEntryLineDto,
  JournalEntryListItemDto,
  JournalEntryStatus,
  ProfitAndLossResponse,
  ReportLine,
  ReverseJournalEntryInput,
  TrialBalanceResponse,
  TrialBalanceRow,
  UpdateAccountInput,
  UpdateJournalEntryInput,
} from '@avuny/contracts/accounting';
