import { ListRow } from '../../../design-system';
import type { ItemListItemDto } from '../types';

/**
 * Row card. Pure view: all strings are already translated by the caller.
 * Mirrors apps/web/src/features/item-module/list/item-mobile-card.tsx.
 */
export function ItemMobileCard({
  item,
  statusLabel,
  trackedLabel,
  onPress,
}: {
  item: ItemListItemDto;
  /** Already-translated status label ("Active" / "Inactive"). */
  statusLabel: string;
  /** Already-translated tracking label, e.g. "Tracked · Batches". Null hides it. */
  trackedLabel: string | null;
  onPress?: () => void;
}) {
  const subtitleParts = [
    item.sku ?? undefined,
    item.categoryName,
    item.baseUnit.symbol,
    trackedLabel ?? undefined,
  ].filter(Boolean);
  const stock =
    item.availableQuantity != null
      ? `${item.availableQuantity} ${item.baseUnit.symbol}`
      : undefined;

  return (
    <ListRow
      title={item.name}
      subtitle={subtitleParts.join(' · ')}
      value={stock}
      status={item.isActive ? 'active' : 'inactive'}
      statusLabel={statusLabel}
      onPress={onPress}
      showChevron={Boolean(onPress)}
    />
  );
}
