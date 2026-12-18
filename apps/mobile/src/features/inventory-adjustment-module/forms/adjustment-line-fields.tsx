import { Pressable, Text, View } from 'react-native';
import { Selector, TextInput, type SelectorOption } from '../../../design-system';
import type { InventoryAdjustmentFormCopy } from './inventory-adjustment-form-types';

/** One line's form state. `snapshotToken` / `systemQuantitySelectedUnit` /
 * `proposedUnitCost` are filled by the line editor from the snapshot;
 * `isBatchTracked` is filled from the item. They are form fields, not
 * rendered inputs (except through the derived displays below). */
export type AdjustmentLineFormValues = {
  itemId: string;
  locationId: string;
  unitId: string;
  countedQuantity: string;
  unitCost: string;
  zeroCostReason: string;
  notes: string;
  snapshotToken: string;
  systemQuantitySelectedUnit: string;
  proposedUnitCost: string;
  isBatchTracked: boolean;
};

export const EMPTY_ADJUSTMENT_LINE: AdjustmentLineFormValues = {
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
};

/**
 * Pure line fields. UI only — no hooks, no API. `isGain` (counted above
 * system) decides whether the cost fields show; the editor computes it
 * from the snapshot.
 */
export type AdjustmentLineFieldsProps = {
  lineNumber: number;
  values: AdjustmentLineFormValues;
  itemOptions: readonly SelectorOption[];
  locationOptions: readonly SelectorOption[];
  unitOptions: readonly SelectorOption[];
  snapshotLoading: boolean;
  snapshotError: boolean;
  isGain: boolean;
  copy: InventoryAdjustmentFormCopy;
  onChange: (patch: Partial<AdjustmentLineFormValues>) => void;
  onRemove: () => void;
  canRemove: boolean;
};

export function AdjustmentLineFields({
  lineNumber,
  values,
  itemOptions,
  locationOptions,
  unitOptions,
  snapshotLoading,
  snapshotError,
  isGain,
  copy,
  onChange,
  onRemove,
  canRemove,
}: AdjustmentLineFieldsProps) {
  return (
    <View className="gap-3 rounded-xl border border-border bg-card p-3">
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-semibold text-foreground">
          {copy.linesTitle} {lineNumber}
        </Text>
        {canRemove ? (
          <Pressable
            onPress={onRemove}
            accessibilityRole="button"
            accessibilityLabel={copy.removeLineLabel}
            className="rounded-lg border border-border px-3 py-1.5 active:bg-muted"
          >
            <Text className="text-sm text-destructive">{copy.removeLineLabel}</Text>
          </Pressable>
        ) : null}
      </View>

      <Selector
        label={copy.itemLabel}
        title={copy.itemTitle}
        placeholder={copy.itemPlaceholder}
        options={itemOptions}
        value={values.itemId || null}
        onSelect={(itemId) =>
          onChange({
            itemId,
            unitId: '',
            snapshotToken: '',
            systemQuantitySelectedUnit: '',
            proposedUnitCost: '',
            unitCost: '',
            zeroCostReason: '',
            isBatchTracked: false,
          })
        }
      />

      {values.isBatchTracked ? (
        <Text role="alert" className="text-sm text-destructive">
          {copy.batchNotSupportedLabel}
        </Text>
      ) : null}

      <Selector
        label={copy.locationLabel}
        title={copy.locationTitle}
        placeholder={copy.locationPlaceholder}
        options={locationOptions}
        value={values.locationId || null}
        onSelect={(locationId) =>
          onChange({
            locationId,
            snapshotToken: '',
            systemQuantitySelectedUnit: '',
            proposedUnitCost: '',
          })
        }
      />

      <Selector
        label={copy.unitLabel}
        title={copy.unitTitle}
        placeholder={copy.unitPlaceholder}
        options={unitOptions}
        value={values.unitId || null}
        onSelect={(unitId) =>
          onChange({
            unitId,
            snapshotToken: '',
            systemQuantitySelectedUnit: '',
            proposedUnitCost: '',
          })
        }
      />

      {snapshotLoading ? (
        <Text className="text-sm text-muted-foreground">{copy.snapshotLoadingLabel}</Text>
      ) : null}
      {snapshotError ? (
        <Text role="alert" className="text-sm text-destructive">
          {copy.snapshotErrorLabel}
        </Text>
      ) : null}
      {values.systemQuantitySelectedUnit !== '' ? (
        <Text className="text-sm text-foreground">
          {copy.systemQuantityLabel}: {values.systemQuantitySelectedUnit}
        </Text>
      ) : null}

      <TextInput
        label={copy.countedQuantityLabel}
        value={values.countedQuantity}
        onChangeText={(countedQuantity) => onChange({ countedQuantity })}
        placeholder={copy.countedQuantityPlaceholder}
        keyboardType="decimal-pad"
      />

      {isGain ? (
        <>
          <TextInput
            label={copy.unitCostLabel}
            value={values.unitCost}
            onChangeText={(unitCost) => onChange({ unitCost, zeroCostReason: '' })}
            placeholder={copy.unitCostPlaceholder}
            keyboardType="decimal-pad"
          />
          <Text className="text-xs text-muted-foreground">{copy.unitCostHint}</Text>
          {values.proposedUnitCost !== '' ? (
            <Text className="text-xs text-muted-foreground">
              {copy.proposedCostHint} {values.proposedUnitCost}
            </Text>
          ) : null}
          {values.unitCost.trim() === '0' ? (
            <Selector
              label={copy.zeroCostReasonLabel}
              title={copy.zeroCostReasonTitle}
              placeholder={copy.zeroCostReasonPlaceholder}
              options={['SAMPLE', 'PROMOTION', 'FREE_ISSUE', 'OTHER'].map((reason) => ({
                value: reason,
                label: copy.getZeroCostReasonLabel(reason),
              }))}
              value={values.zeroCostReason || null}
              onSelect={(zeroCostReason) => onChange({ zeroCostReason })}
            />
          ) : null}
        </>
      ) : null}

      <TextInput
        label={copy.notesLabel}
        value={values.notes}
        onChangeText={(notes) => onChange({ notes })}
        placeholder={copy.notesPlaceholder}
      />
    </View>
  );
}
