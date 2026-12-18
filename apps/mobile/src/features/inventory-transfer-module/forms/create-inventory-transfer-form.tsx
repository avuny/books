import { useEffect } from 'react';
import { Controller, FormProvider, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Selector, TextInput, type SelectorOption } from '../../../design-system';
import { useDirtyBackGuard } from '../../../lib/navigation/use-dirty-back-guard';
import type { CreateInventoryTransferInput } from '../types';
import { validateCreateTransfer } from '../inventory-transfer-api';
import type { InventoryTransferFormCopy } from './inventory-transfer-form-types';
import { TransferLineEditor } from './transfer-line-editor';
import {
  EMPTY_TRANSFER_LINE,
  type TransferLineFormValues,
} from './transfer-line-fields';

/**
 * Pure form. Owns the react-hook-form state (header + `useFieldArray`
 * lines) but no API calls and no i18n: options, copy and the submit
 * callback come from the container.
 *
 * Validation: the contracts schema runs on submit (`safeParse`, no
 * zodResolver in this app) plus the same-location check — the server
 * rejects a line whose source and destination location are equal, so
 * the form reports it on the line before submitting.
 */
export type CreateTransferFormValues = {
  date: string;
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  referenceNumber: string;
  description: string;
  lines: TransferLineFormValues[];
};

export type CreateTransferFormProps = {
  copy: InventoryTransferFormCopy;
  warehouseOptions: readonly SelectorOption[];
  itemOptions: readonly SelectorOption[];
  sourceLocationOptions: readonly SelectorOption[];
  destinationLocationOptions: readonly SelectorOption[];
  orgId: string;
  onSubmit: (values: CreateInventoryTransferInput) => void;
  /** The container reloads location options when a warehouse changes. */
  onSourceWarehouseChange?: (warehouseId: string) => void;
  onDestinationWarehouseChange?: (warehouseId: string) => void;
  isPending: boolean;
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null;
};

const emptyToUndefined = (value: string): string | undefined =>
  value.trim() === '' ? undefined : value.trim();

export function CreateInventoryTransferForm({
  copy,
  warehouseOptions,
  itemOptions,
  sourceLocationOptions,
  destinationLocationOptions,
  orgId,
  onSubmit,
  onSourceWarehouseChange,
  onDestinationWarehouseChange,
  isPending,
  errorMessage,
}: CreateTransferFormProps) {
  const form = useForm<CreateTransferFormValues>({
    defaultValues: {
      date: new Date().toISOString().slice(0, 10),
      sourceWarehouseId: '',
      destinationWarehouseId: '',
      referenceNumber: '',
      description: '',
      lines: [{ ...EMPTY_TRANSFER_LINE }],
    },
  });

  // Warn before discarding the draft on back (hardware or header).
  // `date` defaults to today, so an untouched form is not dirty.
  useDirtyBackGuard(form.formState.isDirty, {
    title: copy.unsavedTitle,
    message: copy.unsavedMessage,
    discardLabel: copy.unsavedDiscardLabel,
    cancelLabel: copy.unsavedCancelLabel,
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'lines',
  });
  const sourceWarehouseId = useWatch({
    control: form.control,
    name: 'sourceWarehouseId',
  });
  const destinationWarehouseId = useWatch({
    control: form.control,
    name: 'destinationWarehouseId',
  });

  // A warehouse change invalidates that side's line locations.
  useEffect(() => {
    onSourceWarehouseChange?.(sourceWarehouseId);
    const lines = form.getValues('lines');
    lines.forEach((_line, index) => {
      form.setValue(`lines.${index}.sourceLocationId`, '');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceWarehouseId]);
  useEffect(() => {
    onDestinationWarehouseChange?.(destinationWarehouseId);
    const lines = form.getValues('lines');
    lines.forEach((_line, index) => {
      form.setValue(`lines.${index}.destinationLocationId`, '');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destinationWarehouseId]);

  const handleSubmit = (values: CreateTransferFormValues) => {
    let blocked = false;
    values.lines.forEach((line, index) => {
      if (line.isBatchTracked) {
        form.setError(`lines.${index}.itemId`, {
          message: copy.batchNotSupportedLabel,
        });
        blocked = true;
        return;
      }
      if (
        line.sourceLocationId !== '' &&
        line.sourceLocationId === line.destinationLocationId
      ) {
        form.setError(`lines.${index}.destinationLocationId`, {
          message: copy.sameLocationLabel,
        });
        blocked = true;
      }
    });
    if (blocked) return;

    const candidate = {
      date: values.date.trim(),
      sourceWarehouseId: values.sourceWarehouseId,
      destinationWarehouseId: values.destinationWarehouseId,
      referenceNumber: emptyToUndefined(values.referenceNumber),
      description: emptyToUndefined(values.description),
      lines: values.lines.map((line) => ({
        itemId: line.itemId,
        sourceLocationId: line.sourceLocationId,
        destinationLocationId: line.destinationLocationId,
        unitId: line.unitId,
        quantity: line.quantity.trim(),
        notes: emptyToUndefined(line.notes),
      })),
    };

    const result = validateCreateTransfer(candidate);
    if (!result.ok) {
      let formLevel: string | null = null;
      for (const issue of result.issues) {
        const path = issue.path.map((segment) => String(segment)).join('.');
        if (
          path.startsWith('lines.') ||
          ['date', 'sourceWarehouseId', 'destinationWarehouseId', 'referenceNumber', 'description'].includes(path)
        ) {
          form.setError(path as never, { message: issue.message });
        } else {
          formLevel = issue.message;
        }
      }
      if (formLevel) form.setError('root', { message: formLevel });
      return;
    }
    onSubmit(result.data);
  };

  return (
    <FormProvider {...form}>
      <View className="flex-1">
        <ScrollView className="flex-1 px-4" contentContainerClassName="gap-4 py-4">
          <View className="gap-1">
            <Text className="text-xl font-semibold text-foreground">{copy.title}</Text>
            <Text className="text-sm text-muted-foreground">{copy.description}</Text>
          </View>

          {errorMessage || form.formState.errors.root?.message ? (
            <Text role="alert" className="text-sm text-destructive">
              {errorMessage ?? form.formState.errors.root?.message}
            </Text>
          ) : null}

          <Controller
            control={form.control}
            name="date"
            render={({ field, fieldState }) => (
              <TextInput
                label={copy.dateLabel}
                value={field.value}
                onChangeText={field.onChange}
                placeholder={copy.datePlaceholder}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="numbers-and-punctuation"
                error={fieldState.error?.message ?? null}
              />
            )}
          />
          <Controller
            control={form.control}
            name="sourceWarehouseId"
            render={({ field, fieldState }) => (
              <View className="gap-1">
                <Selector
                  label={copy.sourceWarehouseLabel}
                  title={copy.sourceWarehouseTitle}
                  placeholder={copy.sourceWarehousePlaceholder}
                  options={warehouseOptions}
                  value={field.value || null}
                  onSelect={field.onChange}
                />
                {fieldState.error?.message ? (
                  <Text className="text-xs text-destructive">{fieldState.error.message}</Text>
                ) : null}
              </View>
            )}
          />
          <Controller
            control={form.control}
            name="destinationWarehouseId"
            render={({ field, fieldState }) => (
              <View className="gap-1">
                <Selector
                  label={copy.destinationWarehouseLabel}
                  title={copy.destinationWarehouseTitle}
                  placeholder={copy.destinationWarehousePlaceholder}
                  options={warehouseOptions}
                  value={field.value || null}
                  onSelect={field.onChange}
                />
                {fieldState.error?.message ? (
                  <Text className="text-xs text-destructive">{fieldState.error.message}</Text>
                ) : null}
              </View>
            )}
          />
          <Controller
            control={form.control}
            name="referenceNumber"
            render={({ field, fieldState }) => (
              <TextInput
                label={copy.referenceLabel}
                value={field.value}
                onChangeText={field.onChange}
                placeholder={copy.referencePlaceholder}
                error={fieldState.error?.message ?? null}
              />
            )}
          />
          <Controller
            control={form.control}
            name="description"
            render={({ field, fieldState }) => (
              <TextInput
                label={copy.descriptionLabel}
                value={field.value}
                onChangeText={field.onChange}
                placeholder={copy.descriptionPlaceholder}
                error={fieldState.error?.message ?? null}
              />
            )}
          />

          <Text className="text-base font-semibold text-foreground">{copy.linesTitle}</Text>
          {fields.map((field, index) => (
            <TransferLineEditor
              key={field.id}
              orgId={orgId}
              index={index}
              copy={copy}
              itemOptions={itemOptions}
              sourceLocationOptions={sourceLocationOptions}
              destinationLocationOptions={destinationLocationOptions}
              onRemove={() => remove(index)}
              canRemove={fields.length > 1}
            />
          ))}
          <Pressable
            onPress={() => append({ ...EMPTY_TRANSFER_LINE })}
            accessibilityRole="button"
            className="items-center rounded-lg border border-dashed border-border py-3 active:bg-muted"
          >
            <Text className="text-sm font-medium text-primary">+ {copy.addLineLabel}</Text>
          </Pressable>
        </ScrollView>
        <View className="border-t border-border bg-card px-4 py-3">
          <Button
            label={isPending ? copy.savingLabel : copy.saveDraftLabel}
            onPress={form.handleSubmit(handleSubmit)}
            loading={isPending}
            disabled={isPending}
          />
        </View>
      </View>
    </FormProvider>
  );
}
