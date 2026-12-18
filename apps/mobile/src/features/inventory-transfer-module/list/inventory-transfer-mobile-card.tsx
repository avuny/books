import { ListRow } from '../../../design-system';
import type { InventoryTransferListItemDto } from '../types';

/** Row card. Pure view: all strings are already translated by the caller. */
export function InventoryTransferMobileCard({
  transfer,
  statusLabel,
  onPress,
}: {
  transfer: InventoryTransferListItemDto;
  /** Already-translated status label. */
  statusLabel: string;
  onPress?: () => void;
}) {
  const route = `${transfer.sourceWarehouseName ?? ''} → ${transfer.destinationWarehouseName ?? ''}`;

  return (
    <ListRow
      title={transfer.number}
      subtitle={`${transfer.date} · ${route}`}
      value={`${transfer.lineCount}`}
      status={transfer.status}
      statusLabel={statusLabel}
      onPress={onPress}
      showChevron={Boolean(onPress)}
    />
  );
}
