import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, ErrorState, LoadingSkeleton, Screen, SectionHeader, StatusBadge } from '../../../design-system';
import type { ItemDto } from '../types';
import type { ItemStockDto } from '@avuny/contracts/stock-movement';

/** Pure view: item details. Receives already-translated copy from its container. */
export type ItemDetailsViewCopy = {
  backLabel: string;
  statusLabel: string;
  categoryLabel: string;
  baseUnitLabel: string;
  valuationLabel: string;
  reorderPointLabel: string;
  negativeStockLabel: string;
  createdLabel: string;
  updatedLabel: string;
  settingsTitle: string;
  expiryTrackedLabel: string;
  defaultShelfLifeLabel: string;
  behaviourTitle: string;
  assemblableLabel: string;
  returnableLabel: string;
  pricesTitle: string;
  pricesEmpty: string;
  costPriceLabel: string;
  sellingPriceLabel: string;
  unitLabel: string;
  stockTitle: string;
  stockDescription: string;
  stockEmpty: string;
  newAdjustmentLabel: string;
  onHandLabel: string;
  availableLabel: string;
  reservedLabel: string;
  onOrderLabel: string;
  inTransitLabel: string;
  movementsTitle: string;
  movementsDescription: string;
  yesLabel: string;
  noLabel: string;
  noneLabel: string;
  getValuationLabel: (method: string) => string;
  getShelfLifeUnitLabel: (unit: string) => string;
  retryLabel: string;
  errorMessage: string;
};

export type ItemDetailsViewProps = {
  item: ItemDto | null;
  stock: ItemStockDto | null;
  stockLoading: boolean;
  isLoading: boolean;
  isError: boolean;
  copy: ItemDetailsViewCopy;
  createdAt: string;
  updatedAt: string;
  onBack?: () => void;
  onRetry?: () => void;
  /** New-adjustment tap. The route decides the destination (the
   * adjustment create screen — the form has no item prefill yet, so
   * the item is picked there; see TODO.md). */
  onNewAdjustment?: () => void;
  /** Rendered by the container: the stock-movement history for this item. */
  movements?: ReactNode;
};

function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-start justify-between gap-3 border-b border-border py-2">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <Text className="shrink text-end text-sm text-foreground">{value}</Text>
    </View>
  );
}

export function ItemDetailsView({
  item,
  stock,
  stockLoading,
  isLoading,
  isError,
  copy,
  createdAt,
  updatedAt,
  onBack,
  onRetry,
  onNewAdjustment,
  movements,
}: ItemDetailsViewProps) {
  return (
    <Screen testID="item-details">
      <View className="gap-4 px-4 pb-4">
        {isLoading ? (
          <View className="gap-2" aria-busy>
            <LoadingSkeleton className="h-7 w-1/2" />
            <LoadingSkeleton className="h-40 w-full" />
          </View>
        ) : isError || !item ? (
          <ErrorState
            message={copy.errorMessage}
            retryLabel={copy.retryLabel}
            onRetry={onRetry ?? (() => {})}
          />
        ) : (
          <>
            {onBack ? (
              <Text
                onPress={onBack}
                accessibilityRole="button"
                className="text-sm text-primary"
              >
                {copy.backLabel}
              </Text>
            ) : null}
            <View className="gap-1">
              <View className="flex-row flex-wrap items-center gap-2">
                <Text className="text-xl font-semibold text-foreground">{item.name}</Text>
                <StatusBadge
                  status={item.isActive ? 'active' : 'inactive'}
                  label={copy.statusLabel}
                />
              </View>
              {item.description ? (
                <Text className="text-sm text-muted-foreground">{item.description}</Text>
              ) : null}
              {item.sku ? (
                <Text className="text-sm text-muted-foreground">{item.sku}</Text>
              ) : null}
            </View>

            <Card>
              <FactRow label={copy.categoryLabel} value={item.categoryName} />
              <FactRow
                label={copy.baseUnitLabel}
                value={`${item.baseUnit.name} (${item.baseUnit.symbol})`}
              />
              <FactRow
                label={copy.valuationLabel}
                value={copy.getValuationLabel(item.inventoryValuationMethod)}
              />
              <FactRow
                label={copy.reorderPointLabel}
                value={item.reorderPoint ?? copy.noneLabel}
              />
              <FactRow
                label={copy.negativeStockLabel}
                value={item.allowNegativeStock ? copy.yesLabel : copy.noLabel}
              />
              <FactRow label={copy.createdLabel} value={createdAt} />
              <FactRow label={copy.updatedLabel} value={updatedAt} />
            </Card>

            <SectionHeader title={copy.behaviourTitle} />
            <Card>
              <FactRow
                label={copy.assemblableLabel}
                value={item.canAssembled ? copy.yesLabel : copy.noLabel}
              />
              <FactRow
                label={copy.returnableLabel}
                value={item.isReturnable ? copy.yesLabel : copy.noLabel}
              />
              <FactRow
                label={copy.expiryTrackedLabel}
                value={item.isExpiryTracked ? copy.yesLabel : copy.noLabel}
              />
              {item.expirySettings?.defaultShelfLifeValue != null &&
              item.expirySettings.defaultShelfLifeUnit ? (
                <FactRow
                  label={copy.defaultShelfLifeLabel}
                  value={`${item.expirySettings.defaultShelfLifeValue} ${copy.getShelfLifeUnitLabel(item.expirySettings.defaultShelfLifeUnit)}`}
                />
              ) : null}
            </Card>

            <SectionHeader title={copy.pricesTitle} />
            <Card>
              <FactRow
                label={copy.costPriceLabel}
                value={item.costPrice ?? copy.noneLabel}
              />
              <FactRow
                label={copy.sellingPriceLabel}
                value={item.sellingPrice ?? copy.noneLabel}
              />
              {item.unitPrices.length === 0 ? (
                <Text className="py-2 text-sm text-muted-foreground">{copy.pricesEmpty}</Text>
              ) : (
                item.unitPrices.map((price) => (
                  <FactRow
                    key={price.unit.id}
                    label={`${price.unit.name} (${price.unit.symbol})`}
                    value={`${copy.costPriceLabel}: ${price.costPrice ?? copy.noneLabel} · ${copy.sellingPriceLabel}: ${price.sellingPrice ?? copy.noneLabel}`}
                  />
                ))
              )}
            </Card>

            <SectionHeader
              title={copy.stockTitle}
              subtitle={copy.stockDescription}
            />
            {stockLoading ? (
              <LoadingSkeleton className="h-24 w-full" />
            ) : !stock ? (
              <Text className="text-sm text-muted-foreground">{copy.stockEmpty}</Text>
            ) : (
              <Card>
                <FactRow label={copy.onHandLabel} value={stock.onHand} />
                <FactRow label={copy.availableLabel} value={stock.available} />
                <FactRow label={copy.reservedLabel} value={stock.reserved} />
                <FactRow label={copy.onOrderLabel} value={stock.onOrder} />
                <FactRow label={copy.inTransitLabel} value={stock.inTransit} />
                {stock.warehouses
                  .filter((w) => w.warehouseType === 'physical')
                  .map((w) => (
                    <FactRow
                      key={w.warehouseId}
                      label={w.warehouseName ?? w.warehouseCode ?? w.warehouseId}
                      value={`${w.quantity} ${item.baseUnit.symbol}`}
                    />
                  ))}
              </Card>
            )}

            {onNewAdjustment ? (
              <Button
                label={copy.newAdjustmentLabel}
                variant="secondary"
                onPress={onNewAdjustment}
                testID="item-new-adjustment"
              />
            ) : null}

            <SectionHeader
              title={copy.movementsTitle}
              subtitle={copy.movementsDescription}
            />
            {movements}
          </>
        )}
      </View>
    </Screen>
  );
}
