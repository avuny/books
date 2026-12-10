import { useLocalSearchParams, useRouter } from 'expo-router';
import { CustomerPaymentList } from '../../../../features/customer-payment-module';
import { useMyPermissions } from '../../../../features/permissions-module/permissions-api';
import { hasPermission } from '../../../../features/permissions-module/lib/permissions';

/** Mirrors apps/web/src/routes/organization/$orgId/customer-payments/index.tsx. */
export default function CustomerPaymentsScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  const { data: permissions } = useMyPermissions(orgId);
  return (
    <CustomerPaymentList
      orgId={orgId}
      onRecord={
        hasPermission(permissions, 'create:customer-payment')
          ? () =>
              router.push(`/organization/${orgId}/customer-payments/record`)
          : undefined
      }
    />
  );
}
