import { useTranslation } from 'react-i18next';
import type { InventoryTransferFormCopy } from './inventory-transfer-form-types';

/**
 * The `inventory-transfer` locale has no create/fields sections, so
 * every string here uses `t(key, 'English fallback')`.
 */
export function useInventoryTransferFormCopy(): InventoryTransferFormCopy {
  const { t } = useTranslation(['inventory-transfer', 'common']);
  return {
    title: t('inventory-transfer:ui.newTitle'),
    description: t('inventory-transfer:ui.description'),
    dateLabel: t('inventory-transfer:ui.date'),
    datePlaceholder: 'YYYY-MM-DD',
    sourceWarehouseLabel: t('inventory-transfer:ui.source'),
    sourceWarehousePlaceholder: t('inventory-transfer:ui.source'),
    sourceWarehouseTitle: t('inventory-transfer:ui.source'),
    destinationWarehouseLabel: t(
      'inventory-transfer:ui.destination',
    ),
    destinationWarehousePlaceholder: t(
      'inventory-transfer:ui.destination',
    ),
    destinationWarehouseTitle: t(
      'inventory-transfer:ui.destination',
    ),
    referenceLabel: t('inventory-transfer:ui.reference'),
    referencePlaceholder: t('inventory-transfer:ui.reference'),
    descriptionLabel: t('inventory-transfer:ui.description', 'Description'),
    descriptionPlaceholder: t('inventory-transfer:ui.description', 'Description'),
    linesTitle: t('inventory-transfer:ui.lines'),
    addLineLabel: t('inventory-transfer:ui.addLine'),
    removeLineLabel: t('inventory-transfer:ui.removeLine'),
    itemLabel: t('inventory-transfer:ui.item'),
    itemPlaceholder: t('inventory-transfer:ui.item'),
    itemTitle: t('inventory-transfer:ui.item'),
    sourceLocationLabel: t('inventory-transfer:ui.sourceLocation'),
    sourceLocationPlaceholder: t(
      'inventory-transfer:ui.sourceLocation',
    ),
    sourceLocationTitle: t('inventory-transfer:ui.sourceLocation'),
    destinationLocationLabel: t(
      'inventory-transfer:ui.destinationLocation',
    ),
    destinationLocationPlaceholder: t(
      'inventory-transfer:ui.destinationLocation',
    ),
    destinationLocationTitle: t(
      'inventory-transfer:ui.destinationLocation',
    ),
    unitLabel: t('inventory-transfer:ui.unit'),
    unitPlaceholder: t('inventory-transfer:ui.unit'),
    unitTitle: t('inventory-transfer:ui.unit'),
    quantityLabel: t('inventory-transfer:ui.quantity'),
    quantityPlaceholder: '0',
    notesLabel: t('inventory-transfer:ui.notes'),
    notesPlaceholder: t('inventory-transfer:ui.notes'),
    sameLocationLabel: t(
      'inventory-transfer:ui.sameLocation',
    ),
    batchNotSupportedLabel: t(
      'inventory-transfer:ui.batchNotSupported',
    ),
    saveDraftLabel: t('inventory-transfer:ui.saveDraft'),
    savingLabel: t('common:actions.saving'),
    unsavedTitle: t('common:unsavedChanges.title'),
    unsavedMessage: t(
      'common:unsavedChanges.message',
    ),
    unsavedDiscardLabel: t('common:actions.discard'),
    unsavedCancelLabel: t('common:actions.cancel', 'Cancel'),
  };
}
