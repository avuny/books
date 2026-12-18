import { useLocalSearchParams } from 'expo-router';
import { StockMovementList } from '../../../../features/stock-movement-module';

/** Mirrors apps/web/src/routes/organization/$orgId/stock-movements/index.tsx. */
export default function StockMovementsScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  return <StockMovementList orgId={orgId} />;
}
