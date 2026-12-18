import { useLocalSearchParams, useRouter } from 'expo-router';
import { SalesDeliveryList } from '../../../../../../features/sales-delivery-module';

/** Mirrors apps/web/src/routes/organization/$orgId/sales-orders/$orderId/deliveries/index.tsx. */
export default function SalesDeliveriesScreen() {
  const { orgId, orderId } = useLocalSearchParams<{
    orgId: string;
    orderId: string;
  }>();
  const router = useRouter();
  return (
    <SalesDeliveryList
      orgId={orgId}
      orderId={orderId}
      onSelectDelivery={(delivery) =>
        router.push(
          `/organization/${orgId}/sales-orders/${orderId}/deliveries/${delivery.id}`,
        )
      }
    />
  );
}
