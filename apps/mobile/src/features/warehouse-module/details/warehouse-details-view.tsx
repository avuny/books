import { Text, View } from 'react-native';
import { Card, ErrorState, ListRow, LoadingSkeleton, Screen, SectionHeader, StatusBadge } from '../../../design-system';
import type { WarehouseDto, WarehouseLocationListItemDto } from '../types';
import type { LocationStockSummary } from '../lib/stock-snapshot';

/** Pure view: warehouse details. Receives already-translated copy from its container. */
export type WarehouseDetailsViewCopy = {
  backLabel: string;
  codeLabel: string;
  typeLabel: string;
  statusLabel: string;
  descriptionLabel: string;
  addressLabel: string;
  createdLabel: string;
  updatedLabel: string;
  locationsTitle: string;
  locationsEmpty: string;
  stockTitle: string;
  stockDescription: string;
  stockEmpty: string;
  itemsLabel: string;
  totalLabel: string;
  blockedLabel: string;
  retryLabel: string;
  errorMessage: string;
  getTypeLabel: (type: 'physical' | 'virtual') => string;
  getStatusLabel: (warehouse: WarehouseDto) => string;
  getLocationTypeLabel: (type: string) => string;
};

export type WarehouseDetailsViewProps = {
  warehouse: WarehouseDto | null;
  locations: WarehouseLocationListItemDto[];
  locationsLoading: boolean;
  stock: LocationStockSummary[];
  stockLoading: boolean;
  isLoading: boolean;
  isError: boolean;
  copy: WarehouseDetailsViewCopy;
  createdAt: string;
  updatedAt: string;
  onBack?: () => void;
  onRetry?: () => void;
};

function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-start justify-between gap-3 border-b border-border py-2">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <Text className="shrink text-end text-sm text-foreground">{value}</Text>
    </View>
  );
}

export function WarehouseDetailsView({
  warehouse,
  locations,
  locationsLoading,
  stock,
  stockLoading,
  isLoading,
  isError,
  copy,
  createdAt,
  updatedAt,
  onBack,
  onRetry,
}: WarehouseDetailsViewProps) {
  return (
    <Screen testID="warehouse-details">
      <View className="gap-4 px-4 pb-4">
        {isLoading ? (
          <View className="gap-2" aria-busy>
            <LoadingSkeleton className="h-7 w-1/2" />
            <LoadingSkeleton className="h-40 w-full" />
          </View>
        ) : isError || !warehouse ? (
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
                <Text className="text-xl font-semibold text-foreground">{warehouse.name}</Text>
                <StatusBadge
                  status={warehouse.isActive ? 'active' : 'inactive'}
                  label={copy.getStatusLabel(warehouse)}
                />
              </View>
              {warehouse.description ? (
                <Text className="text-sm text-muted-foreground">{warehouse.description}</Text>
              ) : null}
            </View>

            <Card>
              <FactRow label={copy.codeLabel} value={warehouse.code} />
              <FactRow label={copy.typeLabel} value={copy.getTypeLabel(warehouse.type)} />
              <FactRow label={copy.statusLabel} value={copy.getStatusLabel(warehouse)} />
              {warehouse.addressLine || warehouse.city ? (
                <FactRow
                  label={copy.addressLabel}
                  value={
                    [warehouse.addressLine, warehouse.city, warehouse.region, warehouse.countryCode]
                      .filter(Boolean)
                      .join(', ')
                  }
                />
              ) : null}
              <FactRow label={copy.createdLabel} value={createdAt} />
              <FactRow label={copy.updatedLabel} value={updatedAt} />
            </Card>

            <SectionHeader title={copy.locationsTitle} />
            {locationsLoading ? (
              <LoadingSkeleton className="h-24 w-full" />
            ) : locations.length === 0 ? (
              <Text className="text-sm text-muted-foreground">{copy.locationsEmpty}</Text>
            ) : (
              <View>
                {locations.map((location) => (
                  <ListRow
                    key={location.id}
                    title={location.name}
                    subtitle={`${location.fullCode} · ${copy.getLocationTypeLabel(location.type)}`}
                    status={location.effectiveIsBlocked ? 'blocked' : undefined}
                    statusLabel={
                      location.effectiveIsBlocked ? copy.blockedLabel : undefined
                    }
                  />
                ))}
              </View>
            )}

            <SectionHeader title={copy.stockTitle} subtitle={copy.stockDescription} />
            {stockLoading ? (
              <LoadingSkeleton className="h-24 w-full" />
            ) : stock.length === 0 ? (
              <Text className="text-sm text-muted-foreground">{copy.stockEmpty}</Text>
            ) : (
              <Card>
                {stock.map((row) => (
                  <FactRow
                    key={row.locationId}
                    label={`${row.locationName ?? row.locationCode ?? row.locationId} — ${row.itemCount} ${copy.itemsLabel}`}
                    value={`${copy.totalLabel}: ${row.totalQuantity}`}
                  />
                ))}
              </Card>
            )}
          </>
        )}
      </View>
    </Screen>
  );
}
