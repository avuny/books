import { useEffect } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import type { SelectorOption } from '../../../design-system';
import { useItem } from '../../item-module/item-api';
import {
  useStockSnapshot,
  useUnitCollection,
} from '../inventory-adjustment-api';
import { isGainLine } from '../lib/adjustment-lines';
import type { InventoryAdjustmentFormCopy } from './inventory-adjustment-form-types';
import {
  AdjustmentLineFields,
  type AdjustmentLineFormValues,
} from './adjustment-line-fields';
import type { CreateAdjustmentFormValues } from './create-inventory-adjustment-form';

/**
 * Container for one adjustment line: wires the line's form fields to the
 * item (unit collection + batch tracking) and the stock snapshot
 * (system quantity + token + proposed cost). The rendered fields are the
 * pure `AdjustmentLineFields`.
 */
export function AdjustmentLineEditor({
  orgId,
  warehouseId,
  index,
  copy,
  itemOptions,
  locationOptions,
  onRemove,
  canRemove,
}: {
  orgId: string;
  warehouseId: string;
  index: number;
  copy: InventoryAdjustmentFormCopy;
  itemOptions: readonly SelectorOption[];
  locationOptions: readonly SelectorOption[];
  onRemove: () => void;
  canRemove: boolean;
}) {
  const { control, setValue } = useFormContext<CreateAdjustmentFormValues>();
  const base = `lines.${index}` as const;
  const values = useWatch({ control, name: base }) as AdjustmentLineFormValues;
  const itemId = values?.itemId ?? '';
  const locationId = values?.locationId ?? '';
  const unitId = values?.unitId ?? '';

  const { item } = useItem(orgId, itemId, { enabled: itemId !== '' });
  const { collection } = useUnitCollection(
    orgId,
    item?.unitCollectionId ?? null,
  );
  const snapshotQuery =
    warehouseId && itemId && locationId && unitId
      ? { warehouseId, itemId, locationId, unitId }
      : null;
  const { snapshot, isLoading: snapshotLoading, isError: snapshotError } =
    useStockSnapshot(orgId, snapshotQuery);

  // The item's collection decides the unit options; default to the base unit.
  const unitOptions: SelectorOption[] = (collection?.units ?? []).map((unit) => ({
    value: unit.id,
    label: unit.isBase ? `${unit.name} (${unit.symbol})` : `${unit.name} (${unit.symbol})`,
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

  useEffect(() => {
    if (snapshot) {
      setValue(`${base}.snapshotToken`, snapshot.snapshotToken);
      setValue(
        `${base}.systemQuantitySelectedUnit`,
        snapshot.systemQuantitySelectedUnit,
      );
      setValue(
        `${base}.proposedUnitCost`,
        snapshot.proposedUnitCost ?? '',
      );
      // Pre-fill the server's proposed cost when the user has not typed one.
      if (
        snapshot.proposedUnitCost &&
        (values?.unitCost ?? '') === ''
      ) {
        setValue(`${base}.unitCost`, snapshot.proposedUnitCost);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot, setValue, base]);

  const onChange = (patch: Partial<AdjustmentLineFormValues>) => {
    (Object.keys(patch) as (keyof AdjustmentLineFormValues)[]).forEach((key) => {
      setValue(`${base}.${key}`, patch[key] as never);
    });
  };

  const isGain =
    (values?.countedQuantity ?? '') !== '' &&
    (values?.systemQuantitySelectedUnit ?? '') !== '' &&
    isGainLine(values.countedQuantity, values.systemQuantitySelectedUnit);

  return (
    <AdjustmentLineFields
      lineNumber={index + 1}
      values={
        values ?? {
          itemId: '',
          locationId: '',
          unitId: '',
          countedQuantity: '',
          unitCost: '',
          zeroCostReason: '',
          notes: '',
          snapshotToken: '',
          systemQuantitySelectedUnit: '',
          proposedUnitCost: '',
          isBatchTracked: false,
        }
      }
      itemOptions={itemOptions}
      locationOptions={locationOptions}
      unitOptions={unitOptions}
      snapshotLoading={snapshotLoading}
      snapshotError={snapshotError}
      isGain={isGain}
      copy={copy}
      onChange={onChange}
      onRemove={onRemove}
      canRemove={canRemove}
    />
  );
}
