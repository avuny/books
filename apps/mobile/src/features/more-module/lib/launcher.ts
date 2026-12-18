/**
 * More-launcher row filtering — pure (RN-free, no network). Tested in
 * `__tests__/launcher.test.ts`.
 *
 * Two rules, both from the Phase 5 QA navigation audit:
 *
 * 1. A module with no mobile screen must not appear as usable. The
 *    launcher used to render every sidebar option as a `ListRow`
 *    with `onPress` (and therefore a chevron) even when the route had
 *    no destination for it — 14 of 30 rows did nothing on tap. Rows
 *    are kept only when their key is in `MOBILE_MODULE_DESTINATIONS`
 *    (the route in `src/app/(tabs)/more.tsx` maps each of these to a
 *    real screen). The module definitions themselves are untouched:
 *    the sidebar still returns them and the server still seeds them;
 *    they simply have no launcher row until a screen exists.
 *
 * 2. The orphan accounting screens — banking, journal-entries list,
 *    reports — are real screens with no inbound link (the registry
 *    has a single `accounting` sidebar option, and the launcher row
 *    for it goes only to the chart of accounts). When the
 *    `accounting` option is present they are appended as sub-rows
 *    after it, with labels the container translates. There is no
 *    separate permission key for them: banking, journals and reports
 *    are all served under `read:accounting` on the server (see
 *    `apps/server/src/api/modules/accounting/hono-routes/` — the
 *    list-accounts, trial-balance, profit-and-loss, balance-sheet and
 *    general-ledger routes all check `read:accounting`), so the rows
 *    are gated on `read:accounting`. That is the closest existing
 *    key; a finer-grained banking/journals/reports permission does
 *    not exist in the registry.
 *
 * Permission gating here is read-only navigation, so it fails OPEN
 * when the snapshot is missing (not loaded / query failed): the
 * sidebar response is already server-filtered by permission, so the
 * rows it returned are readable by construction. When the snapshot
 * IS loaded, rows the caller cannot `read:` are dropped. Creates
 * fail closed elsewhere; navigation does not.
 */
import type { PermissionSnapshot } from '@avuny/contracts/role';
import type { SidebarOptionName } from '@avuny/contracts/sidebar';
import { canReadModule } from '../../permissions-module/lib/permissions';
import type {
  AccountingSubRowKey,
  MoreModuleKey,
  MoreSection,
} from '../types';

/**
 * Launcher rows with a real mobile destination. Mirrors the route's
 * `onOpenModule` mapping in `src/app/(tabs)/more.tsx` — keep the two
 * in sync: a key added here without a route mapping is a dead tap
 * again, and a route mapping without a key here is unreachable from
 * the launcher.
 */
export const MOBILE_MODULE_DESTINATIONS: ReadonlySet<MoreModuleKey> =
  new Set<MoreModuleKey>([
    'item',
    'salesOrder',
    'customer',
    'vendor',
    'salesInvoice',
    'customerPayment',
    'vendorBill',
    'purchaseOrder',
    'vendorPayment',
    'warehouse',
    'inventoryAdjustment',
    'inventoryTransfer',
    'stockMovement',
    'accounting',
    'accountingBanking',
    'accountingJournalEntries',
    'accountingReports',
  ]);

/** Accounting sub-screens: their registry key + the label keys. */
export const ACCOUNTING_SUB_ROWS: readonly {
  key: AccountingSubRowKey;
  labelKey: 'banking' | 'journalEntries' | 'reports';
}[] = [
  { key: 'accountingBanking', labelKey: 'banking' },
  { key: 'accountingJournalEntries', labelKey: 'journalEntries' },
  { key: 'accountingReports', labelKey: 'reports' },
];

export interface AccountingSubRowLabels {
  banking: string;
  journalEntries: string;
  reports: string;
}

/**
 * Filter grouped sidebar sections into launcher sections. Drops
 * rows with no destination and (when the snapshot loaded) rows the
 * caller cannot read; appends the accounting sub-rows after the
 * `accounting` row. Empty sections are omitted, never rendered
 * with a fake row.
 */
export function filterLauncherSections(
  sections: readonly MoreSection[],
  permissions: PermissionSnapshot | undefined | null,
  accountingLabels: AccountingSubRowLabels,
): MoreSection[] {
  const out: MoreSection[] = [];
  for (const section of sections) {
    const modules = section.modules.flatMap((row) => {
      if (!MOBILE_MODULE_DESTINATIONS.has(row.key)) return [];
      // Grouped rows are always sidebar rows (`SidebarOptionName`);
      // the pseudo keys (`accountingBanking`, …) are only ever
      // appended by this function below, never present in the input.
      if (
        permissions &&
        !canReadModule(permissions, row.key as SidebarOptionName)
      )
        return [];
      if (row.key !== 'accounting') return [row];
      // Accounting sub-screens, gated on `read:accounting` like the
      // parent row (no finer key exists — see the header comment).
      // The parent row already passed that gate above, so the
      // sub-rows ride on it.
      const subRows = ACCOUNTING_SUB_ROWS.map((sub) => ({
        key: sub.key,
        label: accountingLabels[sub.labelKey],
        path: row.path,
        icon: null,
      }));
      return [row, ...subRows];
    });
    if (modules.length > 0) out.push({ id: section.id, modules });
  }
  return out;
}
