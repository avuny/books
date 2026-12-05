import { ListRow } from '../../../design-system';
import type { InventoryAdjustmentListItemDto } from '../types';

/** Row card. Pure view: all strings are already translated by the caller. */
export function InventoryAdjustmentMobileCard({
  adjustment,
  statusLabel,
  onPress,
}: {
  adjustment: InventoryAdjustmentListItemDto;
  /** Already-translated status label ("Draft" / "Confirmed" / "Cancelled"). */
  statusLabel: string;
  onPress?: () => void;
}) {
  const subtitleParts = [
    adjustment.date,
    adjustment.warehouseName ?? undefined,
    adjustment.reasonName ?? undefined,
  ].filter(Boolean);

  return (
    <ListRow
      title={adjustment.number}
      subtitle={subtitleParts.join(' · ')}
      value={`${adjustment.lineCount}`}
      status={adjustment.status}
      statusLabel={statusLabel}
      onPress={onPress}
      showChevron={Boolean(onPress)}
    />
  );
}
