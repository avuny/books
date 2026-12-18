import { Pressable, Text, View } from 'react-native';
import { Selector, TextInput, type SelectorOption } from '../../../design-system';
import type { InventoryTransferFormCopy } from './inventory-transfer-form-types';

/** One line's form state. `isBatchTracked` is filled by the line editor from the item. */
export type TransferLineFormValues = {
  itemId: string;
  sourceLocationId: string;
  destinationLocationId: string;
  unitId: string;
  quantity: string;
  notes: string;
  isBatchTracked: boolean;
};

export const EMPTY_TRANSFER_LINE: TransferLineFormValues = {
  itemId: '',
  sourceLocationId: '',
  destinationLocationId: '',
  unitId: '',
  quantity: '',
  notes: '',
  isBatchTracked: false,
};

/** Pure line fields. UI only — no hooks, no API. */
export type TransferLineFieldsProps = {
  lineNumber: number;
  values: TransferLineFormValues;
  itemOptions: readonly SelectorOption[];
  sourceLocationOptions: readonly SelectorOption[];
  destinationLocationOptions: readonly SelectorOption[];
  unitOptions: readonly SelectorOption[];
  copy: InventoryTransferFormCopy;
  onChange: (patch: Partial<TransferLineFormValues>) => void;
  onRemove: () => void;
  canRemove: boolean;
};

export function TransferLineFields({
  lineNumber,
  values,
  itemOptions,
  sourceLocationOptions,
  destinationLocationOptions,
  unitOptions,
  copy,
  onChange,
  onRemove,
  canRemove,
}: TransferLineFieldsProps) {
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
          onChange({ itemId, unitId: '', isBatchTracked: false })
        }
      />

      {values.isBatchTracked ? (
        <Text role="alert" className="text-sm text-destructive">
          {copy.batchNotSupportedLabel}
        </Text>
      ) : null}

      <Selector
        label={copy.sourceLocationLabel}
        title={copy.sourceLocationTitle}
        placeholder={copy.sourceLocationPlaceholder}
        options={sourceLocationOptions}
        value={values.sourceLocationId || null}
        onSelect={(sourceLocationId) => onChange({ sourceLocationId })}
      />
      <Selector
        label={copy.destinationLocationLabel}
        title={copy.destinationLocationTitle}
        placeholder={copy.destinationLocationPlaceholder}
        options={destinationLocationOptions}
        value={values.destinationLocationId || null}
        onSelect={(destinationLocationId) => onChange({ destinationLocationId })}
      />
      <Selector
        label={copy.unitLabel}
        title={copy.unitTitle}
        placeholder={copy.unitPlaceholder}
        options={unitOptions}
        value={values.unitId || null}
        onSelect={(unitId) => onChange({ unitId })}
      />
      <TextInput
        label={copy.quantityLabel}
        value={values.quantity}
        onChangeText={(quantity) => onChange({ quantity })}
        placeholder={copy.quantityPlaceholder}
        keyboardType="decimal-pad"
      />
      <TextInput
        label={copy.notesLabel}
        value={values.notes}
        onChangeText={(notes) => onChange({ notes })}
        placeholder={copy.notesPlaceholder}
      />
    </View>
  );
}
