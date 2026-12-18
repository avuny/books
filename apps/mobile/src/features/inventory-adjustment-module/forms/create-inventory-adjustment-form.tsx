import { useEffect } from 'react';
import { Controller, FormProvider, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Selector, TextInput, type SelectorOption } from '../../../design-system';
import { useDirtyBackGuard } from '../../../lib/navigation/use-dirty-back-guard';
import type { CreateInventoryAdjustmentInput, InventoryAdjustmentReasonDto } from '../types';
import { validateCreateAdjustment } from '../inventory-adjustment-api';
import {
  lineDirection,
  reasonAllowsDirection,
} from '../lib/adjustment-lines';
import type { InventoryAdjustmentFormCopy } from './inventory-adjustment-form-types';
import {
  AdjustmentLineEditor,
} from './adjustment-line-editor';
import {
  EMPTY_ADJUSTMENT_LINE,
  type AdjustmentLineFormValues,
} from './adjustment-line-fields';

/**
 * Pure form. Owns the react-hook-form state (header + `useFieldArray`
 * lines) but no API calls and no i18n: options, copy and the submit
 * callback come from the container. Line editors are containers that
 * fetch each line's snapshot/units; the form only holds their results
 * (snapshot token, system quantity, proposed cost) as fields.
 *
 * Validation: the contracts schema runs on submit (`safeParse`, no
 * zodResolver in this app) plus the client-side direction check — a
 * line whose counted-vs-system direction does not match the reason's
 * direction, or has no difference at all, is rejected by the server,
 * so the form reports it on the line before submitting.
 */
export type CreateAdjustmentFormValues = {
  date: string;
  warehouseId: string;
  reasonId: string;
  referenceNumber: string;
  description: string;
  lines: AdjustmentLineFormValues[];
};

export type CreateAdjustmentFormProps = {
  copy: InventoryAdjustmentFormCopy;
  warehouseOptions: readonly SelectorOption[];
  reasonOptions: readonly (SelectorOption & {
    direction: InventoryAdjustmentReasonDto['direction'];
  })[];
  itemOptions: readonly SelectorOption[];
  locationOptions: readonly SelectorOption[];
  orgId: string;
  onSubmit: (values: CreateInventoryAdjustmentInput) => void;
  /** The container reloads location options when the warehouse changes. */
  onWarehouseChange?: (warehouseId: string) => void;
  isPending: boolean;
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null;
};

const emptyToUndefined = (value: string): string | undefined =>
  value.trim() === '' ? undefined : value.trim();

export function CreateInventoryAdjustmentForm({
  copy,
  warehouseOptions,
  reasonOptions,
  itemOptions,
  locationOptions,
  orgId,
  onSubmit,
  onWarehouseChange,
  isPending,
  errorMessage,
}: CreateAdjustmentFormProps) {
  const form = useForm<CreateAdjustmentFormValues>({
    defaultValues: {
      date: new Date().toISOString().slice(0, 10),
      warehouseId: '',
      reasonId: '',
      referenceNumber: '',
      description: '',
      lines: [{ ...EMPTY_ADJUSTMENT_LINE }],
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
  const warehouseId = useWatch({ control: form.control, name: 'warehouseId' });

  // A warehouse change invalidates every line's location + snapshot.
  useEffect(() => {
    onWarehouseChange?.(warehouseId);
    const lines = form.getValues('lines');
    lines.forEach((_line, index) => {
      form.setValue(`lines.${index}.locationId`, '');
      form.setValue(`lines.${index}.snapshotToken`, '');
      form.setValue(`lines.${index}.systemQuantitySelectedUnit`, '');
      form.setValue(`lines.${index}.proposedUnitCost`, '');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  const handleSubmit = (values: CreateAdjustmentFormValues) => {
    const reason = reasonOptions.find((r) => r.value === values.reasonId);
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
        line.countedQuantity.trim() !== '' &&
        line.systemQuantitySelectedUnit !== ''
      ) {
        const direction = lineDirection(
          line.countedQuantity.trim(),
          line.systemQuantitySelectedUnit,
        );
        if (direction === 'NONE') {
          form.setError(`lines.${index}.countedQuantity`, {
            message: copy.noDifferenceLabel,
          });
          blocked = true;
        } else if (
          reason &&
          !reasonAllowsDirection(reason.direction, direction)
        ) {
          form.setError(`lines.${index}.countedQuantity`, {
            message: copy.directionMismatchLabel,
          });
          blocked = true;
        }
      }
    });
    if (blocked) return;

    const candidate = {
      date: values.date.trim(),
      warehouseId: values.warehouseId,
      reasonId: values.reasonId,
      referenceNumber: emptyToUndefined(values.referenceNumber),
      description: emptyToUndefined(values.description),
      lines: values.lines.map((line) => {
        const gain =
          line.countedQuantity.trim() !== '' &&
          line.systemQuantitySelectedUnit !== '' &&
          lineDirection(line.countedQuantity.trim(), line.systemQuantitySelectedUnit) ===
            'INCREASE';
        return {
          itemId: line.itemId,
          locationId: line.locationId,
          unitId: line.unitId,
          countedQuantity: line.countedQuantity.trim(),
          snapshotToken: emptyToUndefined(line.snapshotToken),
          notes: emptyToUndefined(line.notes),
          unitCost: gain ? emptyToUndefined(line.unitCost) : undefined,
          zeroCostReason:
            gain && line.unitCost.trim() === '0'
              ? (line.zeroCostReason as 'SAMPLE' | 'PROMOTION' | 'FREE_ISSUE' | 'OTHER' | undefined)
              : undefined,
          proposedUnitCost:
            gain &&
            line.proposedUnitCost !== '' &&
            line.unitCost.trim() === line.proposedUnitCost
              ? line.proposedUnitCost
              : undefined,
        };
      }),
    };

    const result = validateCreateAdjustment(candidate);
    if (!result.ok) {
      let formLevel: string | null = null;
      for (const issue of result.issues) {
        const path = issue.path
          .map((segment) => String(segment))
          .join('.');
        if (path.startsWith('lines.') || ['date', 'warehouseId', 'reasonId', 'referenceNumber', 'description'].includes(path)) {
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
            name="warehouseId"
            render={({ field, fieldState }) => (
              <View className="gap-1">
                <Selector
                  label={copy.warehouseLabel}
                  title={copy.warehouseTitle}
                  placeholder={copy.warehousePlaceholder}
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
            name="reasonId"
            render={({ field, fieldState }) => (
              <View className="gap-1">
                <Selector
                  label={copy.reasonLabel}
                  title={copy.reasonTitle}
                  placeholder={copy.reasonPlaceholder}
                  options={reasonOptions}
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
            <AdjustmentLineEditor
              key={field.id}
              orgId={orgId}
              warehouseId={warehouseId}
              index={index}
              copy={copy}
              itemOptions={itemOptions}
              locationOptions={locationOptions}
              onRemove={() => remove(index)}
              canRemove={fields.length > 1}
            />
          ))}
          <Pressable
            onPress={() => append({ ...EMPTY_ADJUSTMENT_LINE })}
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
