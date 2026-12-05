import { describe, expect, it } from 'vitest';
import type { AccountDto, TrialBalanceResponse } from '../types';
import {
  balanceForAccount,
  buildAccountTree,
  cashAndBankAccounts,
  flattenTree,
  isInSubtree,
  subtreeBalance,
} from '../lib/account-tree';

const mkAccount = (overrides: Partial<AccountDto> & { id: string }): AccountDto => ({
  orgId: '22222222-2222-4222-8222-222222222222',
  code: '1000',
  name: 'Account',
  description: null,
  type: 'ASSET',
  normalBalance: 'DEBIT',
  parentId: null,
  systemKey: null,
  isSystem: false,
  isActive: true,
  allowPosting: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const ASSETS = mkAccount({ id: 'a-assets', code: '1000', name: 'Assets', allowPosting: false });
const CURRENT = mkAccount({ id: 'a-current', code: '1100', name: 'Current Assets', parentId: 'a-assets', allowPosting: false });
const CASH = mkAccount({ id: 'a-cash', code: '1110', name: 'Cash on Hand', parentId: 'a-current', systemKey: 'CASH', isSystem: true });
const PETTY = mkAccount({ id: 'a-petty', code: '1111', name: 'Petty Cash', parentId: 'a-cash' });
const BANK = mkAccount({ id: 'a-bank', code: '1120', name: 'Bank Accounts', parentId: 'a-current', systemKey: 'BANK', isSystem: true });
const NBE = mkAccount({ id: 'a-nbe', code: '1121', name: 'NBE Current', parentId: 'a-bank' });
const REVENUE = mkAccount({ id: 'a-rev', code: '4000', name: 'Revenue', type: 'REVENUE', normalBalance: 'CREDIT', allowPosting: false });

const trialBalance = (overrides: Partial<TrialBalanceResponse> = {}): TrialBalanceResponse => ({
  asOf: '2026-11-30',
  currency: 'EGP',
  rows: [
    { accountId: 'a-cash', code: '1110', name: 'Cash on Hand', type: 'ASSET', normalBalance: 'DEBIT', parentId: 'a-current', debit: '500000', credit: '0' },
    { accountId: 'a-petty', code: '1111', name: 'Petty Cash', type: 'ASSET', normalBalance: 'DEBIT', parentId: 'a-cash', debit: '50000', credit: '0' },
    { accountId: 'a-nbe', code: '1121', name: 'NBE Current', type: 'ASSET', normalBalance: 'DEBIT', parentId: 'a-bank', debit: '1000000', credit: '200000' },
  ],
  groups: [
    { accountId: 'a-current', code: '1100', name: 'Current Assets', type: 'ASSET', normalBalance: 'DEBIT', parentId: 'a-assets', debit: '1550000', credit: '200000' },
    { accountId: 'a-assets', code: '1000', name: 'Assets', type: 'ASSET', normalBalance: 'DEBIT', parentId: null, debit: '1550000', credit: '200000' },
  ],
  totalDebit: '1550000',
  totalCredit: '200000',
  isBalanced: false,
  ...overrides,
});

describe('buildAccountTree / flattenTree', () => {
  it('nests children under parents, sorted by code, in display order', () => {
    const rows = flattenTree(
      buildAccountTree([NBE, REVENUE, CASH, ASSETS, PETTY, BANK, CURRENT]),
    );
    expect(rows.map((r) => r.account.code)).toEqual([
      '1000', '1100', '1110', '1111', '1120', '1121', '4000',
    ]);
    expect(rows.map((r) => r.depth)).toEqual([0, 1, 2, 3, 2, 3, 0]);
  });

  it('keeps an account with a missing parent visible as a root', () => {
    const orphan = mkAccount({ id: 'a-orphan', code: '9999', parentId: 'missing' });
    const rows = flattenTree(buildAccountTree([orphan]));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.depth).toBe(0);
  });
});

describe('cashAndBankAccounts / isInSubtree', () => {
  it('finds cash and bank subtrees including org-created children', () => {
    const { cash, bank } = cashAndBankAccounts([ASSETS, CURRENT, CASH, PETTY, BANK, NBE, REVENUE]);
    expect(cash.map((a) => a.code)).toEqual(['1110', '1111']);
    expect(bank.map((a) => a.code)).toEqual(['1120', '1121']);
  });

  it('does not treat a sibling subtree as cash', () => {
    const byId = new Map([ASSETS, CURRENT, CASH, BANK].map((a) => [a.id, a]));
    expect(isInSubtree(BANK, 'CASH', byId)).toBe(false);
    expect(isInSubtree(CASH, 'CASH', byId)).toBe(true);
  });
});

describe('balanceForAccount', () => {
  it('returns the signed balance from rows, and rolled-up groups for parents', () => {
    const tb = trialBalance();
    expect(balanceForAccount('a-cash', tb)).toBe('500000');
    expect(balanceForAccount('a-nbe', tb)).toBe('800000');
    expect(balanceForAccount('a-current', tb)).toBe('1350000');
  });

  it('returns null — never a plausible zero — for an unreported account', () => {
    expect(balanceForAccount('a-rev', trialBalance())).toBeNull();
  });
});

describe('subtreeBalance', () => {
  it('sums postable descendants for a group without a groups row', () => {
    const tb = trialBalance({ groups: [] });
    expect(subtreeBalance('a-cash', [CASH, PETTY], tb)).toBe('550000');
  });

  it('returns null when any descendant is unreported', () => {
    const tb = trialBalance({
      rows: trialBalance().rows.filter((r) => r.accountId !== 'a-petty'),
    });
    expect(subtreeBalance('a-cash', [CASH, PETTY], tb)).toBeNull();
  });
});
