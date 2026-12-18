import { useTranslation } from 'react-i18next';
import { useItem } from '../item-api';
import { StockMovementList } from '../../stock-movement-module';
import { useItemStock } from '../../stock-movement-module/stock-movement-api';
import { ItemDetailsView, type ItemDetailsViewCopy } from './item-details-view';

export type ItemDetailsProps = {
  orgId: string;
  itemId: string;
  onBack?: () => void;
  /** New-adjustment tap. The route decides the destination. */
  onNewAdjustment?: () => void;
};

/**
 * Container: calls hooks and builds already-translated `copy`; the view is
 * pure. Stock per warehouse comes from `GET /items/{itemId}/stock`; only
 * physical warehouses are rendered (the view filters `warehouseType`),
 * and in-transit stock is shown as a number, never a virtual warehouse
 * name. Movements come from the stock-movement history scoped to this
 * item, with the server-computed running balance.
 */
export function ItemDetails({ orgId, itemId, onBack, onNewAdjustment }: ItemDetailsProps) {
  const { t, i18n } = useTranslation(['item', 'common']);
  const { item, isLoading, isError, refetch } = useItem(orgId, itemId);
  const { stock, isLoading: stockLoading } = useItemStock(orgId, itemId, {
    enabled: Boolean(itemId),
  });

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
      new Date(iso),
    );

  const copy: ItemDetailsViewCopy = {
    backLabel: t('item:details.back'),
    statusLabel: t(`item:type.${item?.isActive ? 'active' : 'inactive'}`),
    categoryLabel: t('item:details.category'),
    baseUnitLabel: t('item:details.baseUnit'),
    valuationLabel: t('item:details.valuation'),
    reorderPointLabel: t('item:details.reorderPoint'),
    negativeStockLabel: t('item:details.allowNegativeStock'),
    createdLabel: t('item:details.createdAt'),
    updatedLabel: t('item:details.updatedAt'),
    settingsTitle: t('item:details.settingsTitle'),
    expiryTrackedLabel: t('item:details.expiryTracked'),
    defaultShelfLifeLabel: t('item:details.defaultShelfLife'),
    behaviourTitle: t('item:details.flagsTitle'),
    assemblableLabel: t('item:details.assemblable'),
    returnableLabel: t('item:details.returnable'),
    pricesTitle: t('item:details.pricesTitle'),
    pricesEmpty: t('item:details.prices.empty'),
    costPriceLabel: t('item:details.prices.costPrice'),
    sellingPriceLabel: t('item:details.prices.sellingPrice'),
    unitLabel: t('item:details.prices.unit'),
    stockTitle: t('item:details.inventory.title'),
    stockDescription: t('item:details.inventory.description'),
    stockEmpty: t('item:details.inventory.empty'),
    newAdjustmentLabel: t('inventory-adjustment:list.newButton'),
    onHandLabel: t('item:details.inventory.onHand'),
    availableLabel: t('item:details.inventory.available'),
    reservedLabel: t('item:details.inventory.reserved'),
    onOrderLabel: t('item:details.inventory.onOrder'),
    inTransitLabel: t('item:details.inventory.inTransit'),
    movementsTitle: t('item:details.movements.title'),
    movementsDescription: t('item:details.movements.description'),
    yesLabel: t('item:details.yes'),
    noLabel: t('item:details.no'),
    noneLabel: t('item:details.none'),
    getValuationLabel: (method: string) =>
      t(`item:labels.valuation.${method}`, { defaultValue: method }),
    getShelfLifeUnitLabel: (unit: string) =>
      t(`item:labels.shelfLifeUnit.${unit}`, { defaultValue: unit }),
    retryLabel: t('common:actions.retry'),
    errorMessage: t('common:errors.generic'),
  };

  return (
    <ItemDetailsView
      item={item}
      stock={stock}
      stockLoading={stockLoading}
      isLoading={isLoading}
      isError={isError}
      copy={copy}
      createdAt={item ? formatDate(item.createdAt) : ''}
      updatedAt={item ? formatDate(item.updatedAt) : ''}
      onBack={onBack}
      onRetry={() => refetch()}
      onNewAdjustment={onNewAdjustment}
      movements={<StockMovementList orgId={orgId} itemId={itemId} />}
    />
  );
}
