import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useItemOptions } from '../../item-module/item-api';
import { mutationErrorMessage } from '../../../lib/api-errors';
import { showToast } from '../../../design-system';
import { useWarehouseList } from '../../warehouse-module/warehouse-api';
import { useLocationOptions } from '../../inventory-adjustment-module/inventory-adjustment-api';
import { useCreateTransferMutation } from '../inventory-transfer-api';
import type {
  CreateInventoryTransferInput,
  InventoryTransferDto,
} from '../types';
import { CreateInventoryTransferForm } from './create-inventory-transfer-form';
import { useInventoryTransferFormCopy } from './use-inventory-transfer-form-copy';

export type CreateInventoryTransferProps = {
  orgId: string;
  onSuccess?: (transfer: InventoryTransferDto) => void;
};

/**
 * Container: strings + API behaviour wired into the pure form.
 * Creating a transfer is online-only (transfers are not a sync entity)
 * and saves a DRAFT — no stock effect until the draft is dispatched
 * from its details screen. Only physical warehouses are offered: the
 * server rejects a virtual warehouse for transfers. The server enforces
 * `create:inventory-transfer`; a 403 shows the permission message.
 */
export function CreateInventoryTransfer({ orgId, onSuccess }: CreateInventoryTransferProps) {
  const { t } = useTranslation(['inventory-transfer', 'common']);
  const [serverError, setServerError] = useState<string | null>(null);
  const [sourceWarehouseId, setSourceWarehouseId] = useState('');
  const [destinationWarehouseId, setDestinationWarehouseId] = useState('');
  const createMutation = useCreateTransferMutation(orgId);
  const copy = useInventoryTransferFormCopy();
  const { warehouses } = useWarehouseList(orgId, {
    page: 1,
    pageSize: 50,
    status: 'active',
    type: 'physical',
    search: '',
  });
  const { options: itemOptions } = useItemOptions(orgId);
  const { locations: sourceLocations } = useLocationOptions(
    orgId,
    sourceWarehouseId || null,
  );
  const { locations: destinationLocations } = useLocationOptions(
    orgId,
    destinationWarehouseId || null,
  );

  const handleSubmit = async (values: CreateInventoryTransferInput) => {
    setServerError(null);
    try {
      const transfer = await createMutation.mutateAsync(values);
      showToast(t('inventory-transfer:msgs.INVENTORY_TRANSFER_CREATED'));
      onSuccess?.(transfer);
    } catch (e) {
      setServerError(
        mutationErrorMessage(
          e,
          t,
          'inventory-transfer',
          t('inventory-transfer:errors.INVENTORY_TRANSFER_FORBIDDEN'),
          t('common:errors.generic'),
        ),
      );
    }
  };

  return (
    <CreateInventoryTransferForm
      copy={copy}
      warehouseOptions={warehouses.map((w) => ({ value: w.id, label: w.name }))}
      itemOptions={itemOptions.map((o) => ({ value: o.id, label: o.name }))}
      sourceLocationOptions={sourceLocations.map((o) => ({
        value: o.id,
        label: o.name,
      }))}
      destinationLocationOptions={destinationLocations.map((o) => ({
        value: o.id,
        label: o.name,
      }))}
      orgId={orgId}
      onSubmit={handleSubmit}
      onSourceWarehouseChange={setSourceWarehouseId}
      onDestinationWarehouseChange={setDestinationWarehouseId}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  );
}
