import { useLocalSearchParams, useRouter } from 'expo-router';
import { CreateSalesOrderForm } from '../../../../features/sales-order-module';

/** Mirrors apps/web/src/routes/organization/$orgId/sales-orders/create.tsx. */
export default function CreateSalesOrderScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <CreateSalesOrderForm
      orgId={orgId}
      onSuccess={() => router.back()}
      onCancel={() => router.back()}
    />
  );
}
