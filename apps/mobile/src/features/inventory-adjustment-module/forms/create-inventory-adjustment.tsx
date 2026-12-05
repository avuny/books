import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useItemOptions } from '../../item-module/item-api';
import { mutationErrorMessage } from '../../../lib/api-errors';
import { showToast } from '../../../design-system';
import { useWarehouseList } from '../../warehouse-module/warehouse-api';
import {
  useAdjustmentReasons,
  useCreateAdjustmentMutation,
  useLocationOptions,
} from '../inventory-adjustment-api';
import type {
  CreateInventoryAdjustmentInput,
  InventoryAdjustmentDto,
} from '../types';
import { CreateInventoryAdjustmentForm } from './create-inventory-adjustment-form';
import { useInventoryAdjustmentFormCopy } from './use-inventory-adjustment-form-copy';

export type CreateInventoryAdjustmentProps = {
  orgId: string;
  onSuccess?: (adjustment: InventoryAdjustmentDto) => void;
};

/**
 * Container: strings + API behaviour wired into the pure form.
 * Creating an adjustment is online-only (adjustments are not a sync
 * entity) and saves a DRAFT — no stock effect until the draft is
 * confirmed from its details screen. The server enforces
 * `create:inventory-adjustment`; a 403 shows the permission message.
 * Warehouse options are physical warehouses only: the server rejects
 * a virtual warehouse for adjustments.
 */
export function CreateInventoryAdjustment({ orgId, onSuccess }: CreateInventoryAdjustmentProps) {
  const { t } = useTranslation(['inventory-adjustment', 'common']);
  const [serverError, setServerError] = useState<string | null>(null);
  const [warehouseId, setWarehouseId] = useState('');
  const createMutation = useCreateAdjustmentMutation(orgId);
  const copy = useInventoryAdjustmentFormCopy();
  const { warehouses } = useWarehouseList(orgId, {
    page: 1,
    pageSize: 50,
    status: 'active',
    type: 'physical',
    search: '',
  });
  const { reasons } = useAdjustmentReasons(orgId);
  const { options: itemOptions } = useItemOptions(orgId);
  const { locations } = useLocationOptions(orgId, warehouseId || null);

  const handleSubmit = async (values: CreateInventoryAdjustmentInput) => {
    setServerError(null);
    try {
      const adjustment = await createMutation.mutateAsync(values);
      showToast(t('inventory-adjustment:msgs.INVENTORY_ADJUSTMENT_CREATED'));
      onSuccess?.(adjustment);
    } catch (e) {
      setServerError(
        mutationErrorMessage(
          e,
          t,
          'inventory-adjustment',
          t('inventory-adjustment:errors.INVENTORY_ADJUSTMENT_FORBIDDEN'),
          t('common:errors.generic'),
        ),
      );
    }
  };

  return (
    <CreateInventoryAdjustmentForm
      copy={copy}
      warehouseOptions={warehouses.map((w) => ({ value: w.id, label: w.name }))}
      reasonOptions={reasons.map((r) => ({
        value: r.id,
        label: r.name,
        direction: r.direction,
      }))}
      itemOptions={itemOptions.map((o) => ({ value: o.id, label: o.name }))}
      locationOptions={locations.map((o) => ({ value: o.id, label: o.name }))}
      orgId={orgId}
      onSubmit={handleSubmit}
      onWarehouseChange={setWarehouseId}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  );
}
