import { useLocalSearchParams, useRouter } from 'expo-router';
import { WarehouseList } from '../../../../features/warehouse-module';

/** Mirrors apps/web/src/routes/organization/$orgId/warehouses/index.tsx. */
export default function WarehousesScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <WarehouseList
      orgId={orgId}
      onViewWarehouse={(warehouseId) =>
        router.push(`/organization/${orgId}/warehouses/${warehouseId}`)
      }
    />
  );
}
