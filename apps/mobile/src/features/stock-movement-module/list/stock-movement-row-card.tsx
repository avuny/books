import { Text, View } from 'react-native';
import { ListRow } from '../../../design-system';
import type { StockMovementLineHistoryItem } from '@avuny/contracts/stock-movement';
import { getPhysicalMovementDisplay } from '../lib/stock-movement-display';

/** Pure view: one movement row. Quantities stay strings; only the physical warehouse is shown. */
export type StockMovementRowCardCopy = {
  /** Already-translated type label, e.g. "Purchase". */
  getTypeLabel: (type: string) => string;
  /** Already-translated direction label, "IN" / "OUT". */
  getDirectionLabel: (direction: 'IN' | 'OUT') => string;
  /** Already-translated reversal marker. */
  reversalLabel: string;
  /** Already-formatted posted date. */
  postedAt: string;
};

export function StockMovementRowCard({
  movement,
  copy,
  onPress,
}: {
  movement: StockMovementLineHistoryItem;
  copy: StockMovementRowCardCopy;
  onPress?: () => void;
}) {
  const physical = getPhysicalMovementDisplay(movement);
  const signed =
    physical.direction === 'OUT' ? `-${movement.quantity}` : `+${movement.quantity}`;
  const subtitleParts = [
    copy.getTypeLabel(movement.type),
    physical.warehouseName ?? undefined,
    physical.locationLabel ?? undefined,
    movement.sourceRef ?? undefined,
    movement.isReversal ? copy.reversalLabel : undefined,
  ].filter(Boolean);
  const unit = movement.baseUnitSymbol ? ` ${movement.baseUnitSymbol}` : '';

  return (
    <View>
      <ListRow
        title={movement.itemName ?? movement.itemId}
        subtitle={subtitleParts.join(' · ')}
        value={`${signed}${unit}`}
        status={physical.direction}
        statusLabel={copy.getDirectionLabel(physical.direction)}
        onPress={onPress}
        showChevron={Boolean(onPress)}
      />
      <Text className="ps-4 pb-2 text-xs text-muted-foreground">{copy.postedAt}</Text>
    </View>
  );
}
