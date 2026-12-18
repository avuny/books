import { describe, expect, it } from 'vitest';
import {
  buildAccountsQuery,
  buildBalanceSheetQuery,
  buildGeneralLedgerQuery,
  buildJournalEntriesQuery,
  buildProfitAndLossQuery,
  buildTrialBalanceQuery,
  normalizeAccount,
  normalizeAccounts,
  normalizeBalanceSheet,
  normalizeGeneralLedger,
  normalizeJournalEntries,
  normalizeJournalEntry,
  normalizeProfitAndLoss,
  normalizeTrialBalance,
} from '../accounting-api';

/**
 * Payloads below are copied from the shapes the server handlers emit
 * (`apps/server/src/api/modules/accounting/`) and the contracts schemas
 * (`packages/contracts/src/accounting/schemas.ts`). No response fields
 * are invented. The envelope is `{ success: true, data }` — a malformed
 * envelope must throw, never render a plausible zero or empty list.
 */

const account = (overrides: Record<string, unknown> = {}) => ({
  id: '11111111-1111-4111-8111-111111111111',
  orgId: '22222222-2222-4222-8222-222222222222',
  code: '1110',
  name: 'Cash on Hand',
  description: null,
  type: 'ASSET',
  normalBalance: 'DEBIT',
  parentId: '33333333-3333-4333-8333-333333333333',
  systemKey: 'CASH',
  isSystem: true,
  isActive: true,
  allowPosting: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const journalEntry = (overrides: Record<string, unknown> = {}) => ({
  id: '44444444-4444-4444-8444-444444444444',
  orgId: '22222222-2222-4222-8222-222222222222',
  entryNumber: 'JE-000001',
  date: '2026-11-30',
  description: 'Manual adjustment',
  status: 'DRAFT',
  currency: 'EGP',
  sourceType: 'manual',
  sourceId: null,
  sourceRef: null,
  reversalOfId: null,
  reversedById: null,
  totalDebit: '500000',
  totalCredit: '500000',
  createdBy: null,
  postedAt: null,
  postedBy: null,
  createdAt: '2026-11-30T00:00:00.000Z',
  updatedAt: '2026-11-30T00:00:00.000Z',
  ...overrides,
});

describe('accounting query builders', () => {
  it('omits unset account filters and encodes search', () => {
    expect(buildAccountsQuery({})).toBe('');
    expect(buildAccountsQuery({ search: 'cash', type: 'ASSET', pageSize: 200 })).toBe(
      'search=cash&type=ASSET&pageSize=200',
    );
    expect(buildAccountsQuery({ postableOnly: true, isActive: false })).toBe(
      'isActive=false&postableOnly=true',
    );
  });

  it('builds journal filters only from set values', () => {
    expect(buildJournalEntriesQuery({ status: 'POSTED', page: 2 })).toBe(
      'status=POSTED&page=2',
    );
    expect(buildJournalEntriesQuery({})).toBe('');
  });

  it('builds report queries with the exact contract params', () => {
    expect(buildTrialBalanceQuery({ asOf: '2026-11-30', includeZero: true })).toBe(
      'asOf=2026-11-30&includeZero=true',
    );
    expect(buildProfitAndLossQuery({ from: '2026-11-01', to: '2026-11-30' })).toBe(
      'from=2026-11-01&to=2026-11-30',
    );
    expect(buildBalanceSheetQuery({})).toBe('');
    expect(buildGeneralLedgerQuery({ accountId: 'x', page: 1 })).toBe(
      'accountId=x&page=1',
    );
  });
});

describe('accounting response normalization', () => {
  it('parses an accounts page and keeps the server order', () => {
    const data = normalizeAccounts({
      success: true,
      data: { items: [account(), account({ id: '55555555-5555-4555-8555-555555555555', code: '1120', name: 'Bank Accounts', systemKey: 'BANK' })], page: 1, pageSize: 50, total: 2 },
    });
    expect(data.items).toHaveLength(2);
    expect(data.items[0]?.code).toBe('1110');
    expect(data.total).toBe(2);
  });

  it('rejects an accounts envelope without success:true', () => {
    expect(() =>
      normalizeAccounts({ data: { items: [], page: 1, pageSize: 50, total: 0 } }),
    ).toThrow();
    expect(() =>
      normalizeAccounts({ success: false, data: { items: [], page: 1, pageSize: 50, total: 0 } }),
    ).toThrow();
  });

  it('parses a single account', () => {
    expect(normalizeAccount({ success: true, data: account() }).systemKey).toBe('CASH');
  });

  it('parses a journal entries page', () => {
    const data = normalizeJournalEntries({
      success: true,
      data: { items: [journalEntry()], page: 1, pageSize: 20, total: 1 },
    });
    expect(data.items[0]?.entryNumber).toBe('JE-000001');
  });

  it('parses a journal entry with lines', () => {
    const data = normalizeJournalEntry({
      success: true,
      data: journalEntry({
        lines: [
          {
            id: '66666666-6666-4666-8666-666666666666',
            lineNo: 1,
            accountId: '11111111-1111-4111-8111-111111111111',
            accountCode: '1100',
            accountName: 'Cash',
            description: null,
            debit: '500000',
            credit: '0',
          },
        ],
      }),
    });
    expect(data.lines).toHaveLength(1);
    expect(data.lines[0]?.debit).toBe('500000');
  });

  it('rejects a journal entry whose totals are numbers, not minor-unit strings', () => {
    expect(() =>
      normalizeJournalEntry({
        success: true,
        data: journalEntry({ totalDebit: 500000 }),
      }),
    ).toThrow();
  });

  it('parses a trial balance with rows, groups and totals', () => {
    const row = {
      accountId: '11111111-1111-4111-8111-111111111111',
      code: '1110',
      name: 'Cash on Hand',
      type: 'ASSET',
      normalBalance: 'DEBIT',
      parentId: '33333333-3333-4333-8333-333333333333',
      debit: '500000',
      credit: '0',
    };
    const data = normalizeTrialBalance({
      success: true,
      data: {
        asOf: '2026-11-30',
        currency: 'EGP',
        rows: [row],
        groups: [{ ...row, accountId: '33333333-3333-4333-8333-333333333333', code: '1100', name: 'Current Assets', debit: '500000', credit: '0' }],
        totalDebit: '500000',
        totalCredit: '500000',
        isBalanced: true,
      },
    });
    expect(data.isBalanced).toBe(true);
    expect(data.rows).toHaveLength(1);
    expect(data.groups).toHaveLength(1);
  });

  it('parses a profit and loss response without deriving figures', () => {
    const data = normalizeProfitAndLoss({
      success: true,
      data: {
        from: '2026-11-01',
        to: '2026-11-30',
        currency: 'EGP',
        revenue: [{ accountId: '77777777-7777-4777-8777-777777777777', code: '4100', name: 'Sales Revenue', amount: '1000000' }],
        netRevenue: '1000000',
        costOfGoodsSold: [],
        totalCostOfGoodsSold: '0',
        grossProfit: '1000000',
        operatingExpenses: [],
        totalOperatingExpenses: '0',
        netProfit: '1000000',
      },
    });
    expect(data.netProfit).toBe('1000000');
    expect(data.grossProfit).toBe('1000000');
  });

  it('parses a balance sheet with its balanced flag', () => {
    const section = { lines: [], total: '0' };
    const data = normalizeBalanceSheet({
      success: true,
      data: {
        asOf: '2026-11-30',
        currency: 'EGP',
        currentAssets: section,
        nonCurrentAssets: section,
        totalAssets: '500000',
        currentLiabilities: section,
        longTermLiabilities: section,
        totalLiabilities: '0',
        equity: { ...section, currentPeriodEarnings: '500000' },
        totalLiabilitiesAndEquity: '500000',
        isBalanced: true,
      },
    });
    expect(data.isBalanced).toBe(true);
    expect(data.equity.currentPeriodEarnings).toBe('500000');
  });

  it('parses a general ledger page with running balances', () => {
    const data = normalizeGeneralLedger({
      success: true,
      data: {
        account: {
          accountId: '11111111-1111-4111-8111-111111111111',
          code: '1110',
          name: 'Cash on Hand',
          type: 'ASSET',
          normalBalance: 'DEBIT',
        },
        currency: 'EGP',
        from: null,
        to: null,
        openingBalance: '0',
        closingBalance: '500000',
        totalDebit: '500000',
        totalCredit: '0',
        lines: [
          {
            entryId: '44444444-4444-4444-8444-444444444444',
            entryNumber: 'JE-000001',
            date: '2026-11-30',
            description: 'Manual adjustment',
            sourceType: 'manual',
            sourceRef: null,
            debit: '500000',
            credit: '0',
            balance: '500000',
          },
        ],
        page: 1,
        pageSize: 100,
        total: 1,
      },
    });
    expect(data.closingBalance).toBe('500000');
    expect(data.lines[0]?.balance).toBe('500000');
  });
});
