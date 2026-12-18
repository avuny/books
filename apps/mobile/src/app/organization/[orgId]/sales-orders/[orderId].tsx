import { useLocalSearchParams, useRouter } from 'expo-router';
import { SalesOrderDetails } from '../../../../features/sales-order-module';

/** Mirrors apps/web/src/routes/organization/$orgId/sales-orders/$orderId.tsx. */
export default function SalesOrderDetailsScreen() {
  const { orgId, orderId } = useLocalSearchParams<{
    orgId: string;
    orderId: string;
  }>();
  const router = useRouter();
  return (
    <SalesOrderDetails
      orgId={orgId}
      orderId={orderId}
      onBack={() => router.back()}
      onSelectDelivery={(delivery) =>
        router.push(
          `/organization/${orgId}/sales-orders/${orderId}/deliveries/${delivery.id}`,
        )
      }
    />
  );
}
