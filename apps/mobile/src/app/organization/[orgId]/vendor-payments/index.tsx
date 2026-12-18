import { useLocalSearchParams, useRouter } from 'expo-router';
import { VendorPaymentList } from '../../../../features/vendor-payment-module';
import { useMyPermissions } from '../../../../features/permissions-module/permissions-api';
import { hasPermission } from '../../../../features/permissions-module/lib/permissions';

/** Mirrors apps/web/src/routes/organization/$orgId/vendor-payments/index.tsx. */
export default function VendorPaymentsScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  const { data: permissions } = useMyPermissions(orgId);
  return (
    <VendorPaymentList
      orgId={orgId}
      onOpenPayment={(paymentId) =>
        router.push(`/organization/${orgId}/vendor-payments/${paymentId}`)
      }
      onCreate={
        hasPermission(permissions, 'create:vendor-payment')
          ? () =>
              router.push(`/organization/${orgId}/vendor-payments/record`)
          : undefined
      }
    />
  );
}
