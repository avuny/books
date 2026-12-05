import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCreateItemMutation, useItemCategories, useUnits } from '../item-api';
import { mutationErrorMessage } from '../../../lib/api-errors';
import { showToast } from '../../../design-system';
import type { CreateItemInput, ItemDto } from '../types';
import { CreateItemForm } from './create-item-form';
import type { CreateItemFormCopy } from './create-item-form-types';
import { useCreateItemFormCopy } from './use-create-item-form-copy';

export type CreateItemProps = {
  orgId: string;
  onSuccess?: (item: ItemDto) => void;
};

/**
 * Container: strings + API behaviour wired into the pure form.
 * Item creation is online-only: `item` is not a sync-writable entity
 * (reference data is server-owned), so the form posts via `apiClient`
 * and fails visibly offline instead of queueing. The server enforces
 * `create:item`; a 403 shows the permission message.
 */
export function CreateItem({ orgId, onSuccess }: CreateItemProps) {
  const { t } = useTranslation(['item', 'common']);
  const [serverError, setServerError] = useState<string | null>(null);
  const createMutation = useCreateItemMutation(orgId);
  const copy: CreateItemFormCopy = useCreateItemFormCopy();
  const { categories } = useItemCategories(orgId);
  const { units } = useUnits(orgId);

  const handleSubmit = async (values: CreateItemInput) => {
    setServerError(null);
    try {
      const item = await createMutation.mutateAsync(values);
      showToast(t('item:msgs.ITEM_CREATED'));
      onSuccess?.(item);
    } catch (e) {
      setServerError(
        mutationErrorMessage(
          e,
          t,
          'item',
          t('item:errors.ITEM_FORBIDDEN', 'You do not have access to this item.'),
          t('common:errors.generic'),
        ),
      );
    }
  };

  return (
    <CreateItemForm
      copy={copy}
      categoryOptions={categories.map((c) => ({ value: c.id, label: c.name }))}
      unitOptions={units.map((u) => ({
        value: u.id,
        label: `${u.name} (${u.symbol})`,
      }))}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  );
}
