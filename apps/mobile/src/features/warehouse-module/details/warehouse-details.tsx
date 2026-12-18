import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useWarehouse, useWarehouseLocations } from '../warehouse-api';
import { groupBalancesByLocation } from '../lib/stock-snapshot';
import { useStockBalances } from '../../stock-movement-module/stock-movement-api';
import { WarehouseDetailsView, type WarehouseDetailsViewCopy } from './warehouse-details-view';

export type WarehouseDetailsProps = {
  orgId: string;
  warehouseId: string;
  onBack?: () => void;
};

/**
 * Container: calls hooks and builds already-translated `copy`; the view is
 * pure. Locations come from `GET /locations?warehouseId=`; the stock
 * snapshot groups `GET /stock-balances?warehouseId=` rows by location
 * (exact decimal totals, no item names exist on balance rows, so the
 * snapshot shows per-location item counts + totals, not bare item ids).
 */
export function WarehouseDetails({ orgId, warehouseId, onBack }: WarehouseDetailsProps) {
  const { t, i18n } = useTranslation(['warehouse', 'warehouse-location', 'common']);
  const { warehouse, isLoading, isError, refetch } = useWarehouse(orgId, warehouseId);
  const { locations, isLoading: locationsLoading } = useWarehouseLocations(
    orgId,
    warehouseId,
  );
  const { balances, isLoading: stockLoading } = useStockBalances(orgId, {
    page: 1,
    pageSize: 50,
    warehouseId,
  });

  const stock = useMemo(() => groupBalancesByLocation(balances), [balances]);

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
      new Date(iso),
    );

  const copy: WarehouseDetailsViewCopy = {
    backLabel: t('warehouse:details.back'),
    codeLabel: t('warehouse:details.code'),
    typeLabel: t('warehouse:details.type'),
    statusLabel: t('warehouse:details.status'),
    descriptionLabel: t('warehouse:details.description'),
    addressLabel: t('warehouse:details.address'),
    createdLabel: t('warehouse:details.createdAt'),
    updatedLabel: t('warehouse:details.updatedAt'),
    locationsTitle: t('warehouse-location:list.title', 'Locations'),
    locationsEmpty: t('warehouse-location:empty.title', 'No locations yet.'),
    stockTitle: t('warehouse:details.stockTitle'),
    stockDescription: t(
      'warehouse:details.stockDescription',
    ),
    stockEmpty: t('warehouse:details.stockEmpty'),
    itemsLabel: t('warehouse:details.stockItems'),
    totalLabel: t('warehouse:details.stockTotal'),
    blockedLabel: t('warehouse-location:labels.states.blocked', 'Blocked'),
    retryLabel: t('common:actions.retry'),
    errorMessage: t('common:errors.generic'),
    getTypeLabel: (type) => t(`warehouse:labels.types.${type}`),
    getStatusLabel: (w) => {
      const parts: string[] = [];
      if (w.isDefault) parts.push(t('warehouse:badges.default'));
      if (w.isSystem) parts.push(t('warehouse:badges.system'));
      parts.push(t(`warehouse:labels.states.${w.isActive ? 'active' : 'inactive'}`));
      return parts.join(' · ');
    },
    getLocationTypeLabel: (type) =>
      t(`warehouse-location:labels.types.${type}`, { defaultValue: type }),
  };

  return (
    <WarehouseDetailsView
      warehouse={warehouse}
      locations={locations}
      locationsLoading={locationsLoading}
      stock={stock}
      stockLoading={stockLoading}
      isLoading={isLoading}
      isError={isError}
      copy={copy}
      createdAt={warehouse ? formatDate(warehouse.createdAt) : ''}
      updatedAt={warehouse ? formatDate(warehouse.updatedAt) : ''}
      onBack={onBack}
      onRetry={() => refetch()}
    />
  );
}
