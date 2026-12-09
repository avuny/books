import { useEffect } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import type { SelectorOption } from '../../../design-system';
import { useItem } from '../../item-module/item-api';
import { useUnitCollection } from '../../inventory-adjustment-module/inventory-adjustment-api';
import type { InventoryTransferFormCopy } from './inventory-transfer-form-types';
import {
  TransferLineFields,
  type TransferLineFormValues,
} from './transfer-line-fields';
import type { CreateTransferFormValues } from './create-inventory-transfer-form';

/**
 * Container for one transfer line: wires the line's form fields to the
 * item (unit collection + batch tracking). The rendered fields are the
 * pure `TransferLineFields`.
 */
export function TransferLineEditor({
  orgId,
  index,
  copy,
  itemOptions,
  sourceLocationOptions,
  destinationLocationOptions,
  onRemove,
  canRemove,
}: {
  orgId: string;
  index: number;
  copy: InventoryTransferFormCopy;
  itemOptions: readonly SelectorOption[];
  sourceLocationOptions: readonly SelectorOption[];
  destinationLocationOptions: readonly SelectorOption[];
  onRemove: () => void;
  canRemove: boolean;
}) {
  const { control, setValue } = useFormContext<CreateTransferFormValues>();
  const base = `lines.${index}` as const;
  const values = useWatch({ control, name: base }) as TransferLineFormValues;
  const itemId = values?.itemId ?? '';
  const unitId = values?.unitId ?? '';

  const { item } = useItem(orgId, itemId, { enabled: itemId !== '' });
  const { collection } = useUnitCollection(
    orgId,
    item?.unitCollectionId ?? null,
  );

  const unitOptions: SelectorOption[] = (collection?.units ?? []).map((unit) => ({
    value: unit.id,
    label: `${unit.name} (${unit.symbol})`,
  }));
  const baseUnitId = collection?.baseUnitId ?? '';

  useEffect(() => {
    if (item && values?.isBatchTracked !== item.isBatchTracked) {
      setValue(`${base}.isBatchTracked`, item.isBatchTracked);
    }
  }, [item, values?.isBatchTracked, setValue, base]);

  useEffect(() => {
    if (collection && !unitId && baseUnitId) {
      setValue(`${base}.unitId`, baseUnitId);
    }
  }, [collection, unitId, baseUnitId, setValue, base]);

  const onChange = (patch: Partial<TransferLineFormValues>) => {
    (Object.keys(patch) as (keyof TransferLineFormValues)[]).forEach((key) => {
      setValue(`${base}.${key}`, patch[key] as never);
    });
  };

  return (
    <TransferLineFields
      lineNumber={index + 1}
      values={
        values ?? {
          itemId: '',
          sourceLocationId: '',
          destinationLocationId: '',
          unitId: '',
          quantity: '',
          notes: '',
          isBatchTracked: false,
        }
      }
      itemOptions={itemOptions}
      sourceLocationOptions={sourceLocationOptions}
      destinationLocationOptions={destinationLocationOptions}
      unitOptions={unitOptions}
      copy={copy}
      onChange={onChange}
      onRemove={onRemove}
      canRemove={canRemove}
    />
  );
}
