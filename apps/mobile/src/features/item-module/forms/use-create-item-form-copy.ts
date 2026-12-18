import { useTranslation } from 'react-i18next';
import type { CreateItemFormCopy } from './create-item-form-types';

export function useCreateItemFormCopy(): CreateItemFormCopy {
  const { t } = useTranslation('item');
  return {
    title: t('item:create.title'),
    description: t('item:create.description'),
    nameLabel: t('item:fields.name.label'),
    namePlaceholder: t('item:fields.name.placeholder'),
    descriptionLabel: t('item:fields.description.label'),
    descriptionPlaceholder: t('item:fields.description.placeholder'),
    skuLabel: t('item:fields.sku.label'),
    skuPlaceholder: t('item:fields.sku.placeholder'),
    barcodeLabel: t('item:fields.barcode.label'),
    barcodePlaceholder: t('item:fields.barcode.placeholder'),
    categoryLabel: t('item:fields.category.label'),
    categoryPlaceholder: t('item:fields.category.placeholder'),
    categoryTitle: t('item:fields.category.label'),
    baseUnitLabel: t('item:fields.baseUnit.label'),
    baseUnitPlaceholder: t('item:fields.baseUnit.placeholder'),
    baseUnitTitle: t('item:fields.baseUnit.label'),
    baseUnitDescription: t('item:fields.baseUnit.description'),
    canAssembledLabel: t('item:fields.canAssembled.label'),
    isReturnableLabel: t('item:fields.isReturnable.label'),
    isInventoryTrackedLabel: t('item:fields.isInventoryTracked.label'),
    isBatchTrackedLabel: t('item:fields.isBatchTracked.label'),
    isBatchTrackedDescription: t('item:fields.isBatchTracked.description'),
    isExpiryTrackedLabel: t('item:fields.isExpiryTracked.label'),
    isExpiryTrackedDescription: t('item:fields.isExpiryTracked.description'),
    costPriceLabel: t('item:fields.costPrice.label'),
    costPricePlaceholder: t('item:fields.costPrice.placeholder'),
    sellingPriceLabel: t('item:fields.sellingPrice.label'),
    sellingPricePlaceholder: t('item:fields.sellingPrice.placeholder'),
    reorderPointLabel: t('item:fields.reorderPoint.label'),
    reorderPointPlaceholder: t('item:fields.reorderPoint.placeholder'),
    submitLabel: t('item:create.submitLabel'),
    submittingLabel: t('item:create.submittingLabel'),
    unsavedTitle: t('common:unsavedChanges.title'),
    unsavedMessage: t(
      'common:unsavedChanges.message',
    ),
    unsavedDiscardLabel: t('common:actions.discard'),
    unsavedCancelLabel: t('common:actions.cancel', 'Cancel'),
  };
}
