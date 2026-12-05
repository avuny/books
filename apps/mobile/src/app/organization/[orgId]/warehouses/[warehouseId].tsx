import { useLocalSearchParams, useRouter } from 'expo-router';
import { WarehouseDetails } from '../../../../features/warehouse-module';

/** Mirrors apps/web/src/routes/organization/$orgId/warehouses/$warehouseId.tsx. */
export default function WarehouseDetailsScreen() {
  const { orgId, warehouseId } = useLocalSearchParams<{
    orgId: string;
    warehouseId: string;
  }>();
  const router = useRouter();
  return (
    <WarehouseDetails
      orgId={orgId}
      warehouseId={warehouseId}
      onBack={() => router.back()}
    />
  );
}
