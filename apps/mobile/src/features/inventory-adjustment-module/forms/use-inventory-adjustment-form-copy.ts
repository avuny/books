import { useTranslation } from 'react-i18next';
import type { InventoryAdjustmentFormCopy } from './inventory-adjustment-form-types';

export function useInventoryAdjustmentFormCopy(): InventoryAdjustmentFormCopy {
  const { t } = useTranslation(['inventory-adjustment', 'inventory-costing', 'common']);
  return {
    title: t('inventory-adjustment:create.title'),
    description: t('inventory-adjustment:create.description'),
    dateLabel: t('inventory-adjustment:fields.date'),
    datePlaceholder: 'YYYY-MM-DD',
    warehouseLabel: t('inventory-adjustment:fields.warehouse'),
    warehousePlaceholder: t('inventory-adjustment:fields.warehouse'),
    warehouseTitle: t('inventory-adjustment:fields.warehouse'),
    reasonLabel: t('inventory-adjustment:fields.reason'),
    reasonPlaceholder: t('inventory-adjustment:fields.reason'),
    reasonTitle: t('inventory-adjustment:fields.reason'),
    referenceLabel: t('inventory-adjustment:fields.referenceNumber'),
    referencePlaceholder: t('inventory-adjustment:fields.referenceNumber'),
    descriptionLabel: t('inventory-adjustment:fields.description'),
    descriptionPlaceholder: t('inventory-adjustment:fields.description'),
    linesTitle: t('inventory-adjustment:details.linesSummary'),
    addLineLabel: t('inventory-adjustment:actions.addLine'),
    removeLineLabel: t('inventory-adjustment:actions.removeLine'),
    itemLabel: t('inventory-adjustment:fields.item'),
    itemPlaceholder: t('inventory-adjustment:fields.item'),
    itemTitle: t('inventory-adjustment:fields.item'),
    locationLabel: t('inventory-adjustment:fields.location'),
    locationPlaceholder: t('inventory-adjustment:fields.location'),
    locationTitle: t('inventory-adjustment:fields.location'),
    unitLabel: t('inventory-adjustment:fields.unit'),
    unitPlaceholder: t('inventory-adjustment:fields.unit'),
    unitTitle: t('inventory-adjustment:fields.unit'),
    countedQuantityLabel: t('inventory-adjustment:fields.countedQuantity'),
    countedQuantityPlaceholder: '0',
    systemQuantityLabel: t('inventory-adjustment:fields.systemQuantity'),
    snapshotLoadingLabel: t(
      'inventory-adjustment:create.snapshotLoading',
    ),
    snapshotErrorLabel: t(
      'inventory-adjustment:create.snapshotError',
    ),
    unitCostLabel: t('inventory-adjustment:create.unitCost'),
    unitCostPlaceholder: '0',
    unitCostHint: t(
      'inventory-adjustment:create.unitCostHint',
    ),
    proposedCostHint: t(
      'inventory-adjustment:create.proposedCostHint',
    ),
    zeroCostReasonLabel: t(
      'inventory-adjustment:create.zeroCostReason',
    ),
    zeroCostReasonPlaceholder: t(
      'inventory-adjustment:create.zeroCostReason',
    ),
    zeroCostReasonTitle: t(
      'inventory-adjustment:create.zeroCostReason',
    ),
    getZeroCostReasonLabel: (reason: string) =>
      t(`inventory-costing:labels.zeroCostReasons.${reason}`, {
        defaultValue: reason,
      }),
    notesLabel: t('inventory-adjustment:fields.notes'),
    notesPlaceholder: t('inventory-adjustment:fields.notes'),
    batchNotSupportedLabel: t(
      'inventory-adjustment:create.batchNotSupported',
    ),
    directionMismatchLabel: t(
      'inventory-adjustment:create.directionMismatch',
    ),
    noDifferenceLabel: t(
      'inventory-adjustment:create.noDifference',
    ),
    saveDraftLabel: t('inventory-adjustment:create.saveDraft'),
    savingLabel: t('common:actions.saving'),
    unsavedTitle: t('common:unsavedChanges.title'),
    unsavedMessage: t(
      'common:unsavedChanges.message',
    ),
    unsavedDiscardLabel: t('common:actions.discard'),
    unsavedCancelLabel: t('common:actions.cancel', 'Cancel'),
  };
}
