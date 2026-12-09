import { useRouter } from 'expo-router';
import MoreScreen from '../../features/more-module';
import { useOrg } from '../../providers/org-context';
import { signOut } from '../../lib/auth/session';

/**
 * More tab. Thin wrapper around the More screen feature
 * (`src/features/more-module/`): grouped module launcher driven by the
 * real sidebar endpoint, org switcher, theme / language settings, sync
 * status and sign-out. The feature never navigates — it calls back and
 * this route decides.
 *
 * - Module rows navigate to the Phase 3 org routes below. Every row
 *   the launcher renders has a destination (the feature filters out
 *   modules with no mobile screen — see
 *   `src/features/more-module/lib/launcher.ts` — so the `else` case
 *   here is unreachable for launcher rows; it stays as a guard, not
 *   as a promise). The orphan accounting screens (banking, journal
 *   entries, reports) are launcher sub-rows under `accounting`.
 * - Sign-out: the feature runs the pending-writes guard first
 *   (`getSignOutWarning` + blocking Dialog) and calls `onSignOut`
 *   only after confirm (or at once when the outbox is empty). This
 *   route performs it: `signOut()` clears the bearer token, then
 *   the user is sent to the auth stack. See `src/lib/auth/session.ts`
 *   for the residual auth gap — there is no real session to revoke
 *   yet (auth is scaffold), so this clears the only token the app
 *   can hold and navigates to sign-in.
 */
export default function MoreRoute() {
  const router = useRouter();
  const { orgId } = useOrg();
  return (
    <MoreScreen
      onOpenModule={(moduleKey) => {
        if (moduleKey === 'item') {
          router.push('/(tabs)/items');
        } else if (moduleKey === 'salesOrder') {
          router.push('/(tabs)/sales-orders');
        } else if (!orgId) {
          return;
        } else if (moduleKey === 'customer') {
          router.push(`/organization/${orgId}/customers`);
        } else if (moduleKey === 'vendor') {
          router.push(`/organization/${orgId}/vendors`);
        } else if (moduleKey === 'salesInvoice') {
          router.push(`/organization/${orgId}/sales-invoices`);
        } else if (moduleKey === 'customerPayment') {
          router.push(`/organization/${orgId}/customer-payments`);
        } else if (moduleKey === 'vendorBill') {
          router.push(`/organization/${orgId}/vendor-bills`);
        } else if (moduleKey === 'purchaseOrder') {
          router.push(`/organization/${orgId}/purchase-orders`);
        } else if (moduleKey === 'vendorPayment') {
          router.push(`/organization/${orgId}/vendor-payments`);
        } else if (moduleKey === 'warehouse') {
          router.push(`/organization/${orgId}/warehouses`);
        } else if (moduleKey === 'inventoryAdjustment') {
          router.push(`/organization/${orgId}/inventory-adjustments`);
        } else if (moduleKey === 'inventoryTransfer') {
          router.push(`/organization/${orgId}/inventory-transfers`);
        } else if (moduleKey === 'stockMovement') {
          router.push(`/organization/${orgId}/stock-movements`);
        } else if (moduleKey === 'accounting') {
          router.push(`/organization/${orgId}/accounting/accounts`);
        } else if (moduleKey === 'accountingBanking') {
          router.push(`/organization/${orgId}/accounting/banking`);
        } else if (moduleKey === 'accountingJournalEntries') {
          router.push(`/organization/${orgId}/accounting/journal-entries`);
        } else if (moduleKey === 'accountingReports') {
          router.push(`/organization/${orgId}/accounting/reports`);
        }
        // Every other module has no mobile screen yet and is filtered
        // out of the launcher before it can be tapped.
      }}
      onSignOut={async () => {
        await signOut();
        router.replace('/(auth)/sign-in');
      }}
    />
  );
}
