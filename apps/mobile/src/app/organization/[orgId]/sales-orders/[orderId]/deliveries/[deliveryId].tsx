import { useLocalSearchParams, useRouter } from 'expo-router';
import { SalesDeliveryDetails } from '../../../../../../features/sales-delivery-module';

/** Mirrors apps/web/src/routes/organization/$orgId/sales-orders/$orderId/deliveries/$deliveryId.tsx. */
export default function SalesDeliveryDetailsScreen() {
  const { orgId, deliveryId } = useLocalSearchParams<{
    orgId: string;
    deliveryId: string;
  }>();
  const router = useRouter();
  return (
    <SalesDeliveryDetails
      orgId={orgId}
      deliveryId={deliveryId}
      onBack={() => router.back()}
    />
  );
}
