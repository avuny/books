/**
 * Pure chart-of-accounts helpers. No React Native import, so vitest can
 * test them without native mocks.
 *
 * The chart is a tree (`parentId`, sorted by code). Cash and bank are
 * not a separate entity: they are the subtrees under the `CASH` (1110)
 * and `BANK` (1120) system accounts, including accounts the organization
 * created underneath them. Balances are never computed here from ledger
 * lines — they come from the trial-balance response (postable `rows`,
 * plus rolled-up `groups` for parent accounts); this file only looks
 * them up and sums already-signed balances.
 */
import type {
  AccountDto,
  TrialBalanceResponse,
  TrialBalanceRow,
} from '../types';
import { trialBalanceSigned } from './money';

export interface AccountTreeNode {
  account: AccountDto;
  children: AccountTreeNode[];
  depth: number;
}

/** Build the chart tree, roots and children sorted by account code. */
export function buildAccountTree(
  accounts: readonly AccountDto[],
): AccountTreeNode[] {
  const byParent = new Map<string | null, AccountDto[]>();
  for (const account of accounts) {
    const siblings = byParent.get(account.parentId) ?? [];
    siblings.push(account);
    byParent.set(account.parentId, siblings);
  }
  for (const siblings of byParent.values()) {
    siblings.sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  }
  const build = (
    parentId: string | null,
    depth: number,
  ): AccountTreeNode[] =>
    (byParent.get(parentId) ?? []).map((account) => ({
      account,
      children: build(account.id, depth + 1),
      depth,
    }));
  // An account whose parent is missing from the page (or a corrupt
  // cycle) still renders: orphaned rows become roots instead of
  // vanishing. A cycle is cut by the depth guard.
  const roots = build(null, 0);
  const seen = new Set<string>();
  const mark = (nodes: AccountTreeNode[]): void => {
    for (const node of nodes) {
      seen.add(node.account.id);
      mark(node.children);
    }
  };
  mark(roots);
  const orphans = accounts.filter((a) => !seen.has(a.id));
  for (const account of orphans) {
    roots.push({ account, children: [], depth: 0 });
  }
  roots.sort((a, b) =>
    a.account.code < b.account.code
      ? -1
      : a.account.code > b.account.code
        ? 1
        : 0,
  );
  return roots;
}

/** Tree flattened to display order, keeping each node's depth. */
export function flattenTree(
  nodes: readonly AccountTreeNode[],
): AccountTreeNode[] {
  const out: AccountTreeNode[] = [];
  const walk = (list: readonly AccountTreeNode[]): void => {
    for (const node of list) {
      out.push(node);
      walk(node.children);
    }
  };
  walk(nodes);
  return out;
}

export type AccountById = ReadonlyMap<string, AccountDto>;

/** True when the account is, or descends from, the `systemKey` account. */
export function isInSubtree(
  account: AccountDto,
  systemKey: string,
  byId: AccountById,
): boolean {
  let current: AccountDto | undefined = account;
  for (let hops = 0; current && hops <= byId.size; hops += 1) {
    if (current.systemKey === systemKey) return true;
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return false;
}

/** Cash accounts (CASH subtree) and bank accounts (BANK subtree). */
export function cashAndBankAccounts(accounts: readonly AccountDto[]): {
  cash: AccountDto[];
  bank: AccountDto[];
} {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  return {
    cash: accounts.filter((a) => isInSubtree(a, 'CASH', byId)),
    bank: accounts.filter((a) => isInSubtree(a, 'BANK', byId)),
  };
}

function findTrialRow(
  accountId: string,
  trialBalance: TrialBalanceResponse,
): TrialBalanceRow | undefined {
  return (
    trialBalance.rows.find((row) => row.accountId === accountId) ??
    trialBalance.groups.find((row) => row.accountId === accountId)
  );
}

/**
 * Signed balance of one account from the trial balance, positive on
 * the account's normal side. `null` when the account has no trial
 * row — with `includeZero=true` that means the server did not report
 * the account, never a plausible zero, so callers show an error/unknown
 * state instead of 0.
 */
export function balanceForAccount(
  accountId: string,
  trialBalance: TrialBalanceResponse,
): string | null {
  const row = findTrialRow(accountId, trialBalance);
  if (!row) return null;
  return trialBalanceSigned(row.debit, row.credit, row.normalBalance);
}

/**
 * Balance of a group account: the sum of its postable descendants'
 * signed balances. `null` when any descendant has no trial row.
 * (The server's rolled-up `groups` row is preferred — see
 * `balanceForAccount` — this is the fallback for a group the server
 * did not roll up, e.g. a user-created parent under CASH/BANK.)
 */
export function subtreeBalance(
  accountId: string,
  accounts: readonly AccountDto[],
  trialBalance: TrialBalanceResponse,
): string | null {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const descendants = accounts.filter((a) => {
    if (a.id === accountId) return a.allowPosting;
    let current: AccountDto | undefined = a;
    for (let hops = 0; current && hops <= byId.size; hops += 1) {
      if (current.parentId === accountId) return a.allowPosting;
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return false;
  });
  let total = 0n;
  for (const account of descendants) {
    const row = trialBalance.rows.find((r) => r.accountId === account.id);
    if (!row) return null;
    total += BigInt(
      trialBalanceSigned(row.debit, row.credit, row.normalBalance),
    );
  }
  return total.toString();
}
