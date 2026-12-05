import { ListRow } from '../../../design-system';
import type { WarehouseListItemDto } from '../types';

/** Row card. Pure view: all strings are already translated by the caller. */
export function WarehouseMobileCard({
  warehouse,
  typeLabel,
  statusLabel,
  onPress,
}: {
  warehouse: WarehouseListItemDto;
  /** Already-translated type label ("Physical" / "Virtual"). */
  typeLabel: string;
  /** Already-translated status label, including Default/System markers. */
  statusLabel: string;
  onPress?: () => void;
}) {
  return (
    <ListRow
      title={warehouse.name}
      subtitle={`${warehouse.code} · ${typeLabel}`}
      status={warehouse.isActive ? 'active' : 'inactive'}
      statusLabel={statusLabel}
      onPress={onPress}
      showChevron={Boolean(onPress)}
    />
  );
}
