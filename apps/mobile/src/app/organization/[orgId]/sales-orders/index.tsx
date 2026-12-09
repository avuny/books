import { useLocalSearchParams, useRouter } from 'expo-router';
import { SalesOrderList } from '../../../../features/sales-order-module';

/** Mirrors apps/web/src/routes/organization/$orgId/sales-orders/index.tsx. */
export default function SalesOrdersScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <SalesOrderList
      orgId={orgId}
      onSelectOrder={(order) =>
        router.push(`/organization/${orgId}/sales-orders/${order.id}`)
      }
      onCreate={() => router.push(`/organization/${orgId}/sales-orders/create`)}
    />
  );
}
