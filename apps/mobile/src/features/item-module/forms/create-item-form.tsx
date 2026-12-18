import { Controller, useForm } from 'react-hook-form';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Selector, TextInput, type SelectorOption } from '../../../design-system';
import { useDirtyBackGuard } from '../../../lib/navigation/use-dirty-back-guard';
import type { CreateItemInput } from '../types';
import { validateCreateItem } from '../item-api';
import type { CreateItemFormCopy } from './create-item-form-types';

/**
 * Pure form. UI + validation only — no i18n, API, auth or navigation
 * knowledge. Validation runs against `CreateItemSchema` from
 * `@avuny/contracts` on submit (there is no `@hookform/resolvers` in
 * this app and no new dependencies are allowed, so the schema is run
 * with `safeParse` and issues are mapped onto fields with `setError`).
 *
 * Scope of this first version: details + prices. Opening stock, unit
 * collections and per-unit prices are not built yet (see TODO.md).
 */
export type CreateItemFormValues = {
  name: string;
  description: string;
  sku: string;
  barcode: string;
  categoryId: string;
  baseUnitId: string;
  canAssembled: boolean;
  isReturnable: boolean;
  isInventoryTracked: boolean;
  isBatchTracked: boolean;
  isExpiryTracked: boolean;
  costPrice: string;
  sellingPrice: string;
  reorderPoint: string;
};

export type CreateItemFormProps = {
  copy: CreateItemFormCopy;
  categoryOptions: readonly SelectorOption[];
  unitOptions: readonly SelectorOption[];
  onSubmit: (values: CreateItemInput) => void;
  isPending: boolean;
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null;
};

function ToggleRow({
  label,
  description,
  value,
  onChange,
  disabled,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value, disabled }}
      className="flex-row items-start gap-3 rounded-lg border border-border bg-card px-3 py-3 active:bg-muted"
    >
      <Text
        aria-hidden
        className={`flex h-6 w-6 items-center justify-center rounded border text-center text-base leading-6 ${
          value ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-transparent'
        }`}
      >
        ✓
      </Text>
      <View className="flex-1 gap-0.5">
        <Text className="text-base text-foreground">{label}</Text>
        {description ? (
          <Text className="text-xs text-muted-foreground">{description}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const emptyToUndefined = (value: string): string | undefined =>
  value.trim() === '' ? undefined : value.trim();

export function CreateItemForm({
  copy,
  categoryOptions,
  unitOptions,
  onSubmit,
  isPending,
  errorMessage,
}: CreateItemFormProps) {
  const form = useForm<CreateItemFormValues>({
    defaultValues: {
      name: '',
      description: '',
      sku: '',
      barcode: '',
      categoryId: '',
      baseUnitId: '',
      canAssembled: false,
      isReturnable: true,
      isInventoryTracked: true,
      isBatchTracked: false,
      isExpiryTracked: false,
      costPrice: '',
      sellingPrice: '',
      reorderPoint: '',
    },
  });

  // Warn before discarding the draft on back (hardware or header):
  // `formState.isDirty` is false until a field changes from its
  // default, so an untouched form backs out silently.
  useDirtyBackGuard(form.formState.isDirty, {
    title: copy.unsavedTitle,
    message: copy.unsavedMessage,
    discardLabel: copy.unsavedDiscardLabel,
    cancelLabel: copy.unsavedCancelLabel,
  });

  const handleSubmit = (values: CreateItemFormValues) => {
    const candidate = {
      name: values.name.trim(),
      description: emptyToUndefined(values.description),
      sku: emptyToUndefined(values.sku),
      barcode: emptyToUndefined(values.barcode),
      categoryId: values.categoryId || undefined,
      baseUnitId: values.baseUnitId || undefined,
      canAssembled: values.canAssembled,
      isReturnable: values.isReturnable,
      isInventoryTracked: values.isInventoryTracked,
      isBatchTracked: values.isBatchTracked,
      isExpiryTracked: values.isExpiryTracked,
      costPrice: emptyToUndefined(values.costPrice),
      sellingPrice: emptyToUndefined(values.sellingPrice),
      reorderPoint: emptyToUndefined(values.reorderPoint),
    };
    const result = validateCreateItem(candidate);
    if (!result.ok) {
      let formLevel: string | null = null;
      const values = form.getValues();
      for (const issue of result.issues) {
        const field = issue.path[0];
        if (typeof field === 'string' && field in values) {
          form.setError(field as keyof CreateItemFormValues, {
            message: issue.message,
          });
        } else {
          formLevel = issue.message;
        }
      }
      if (formLevel) {
        form.setError('root', { message: formLevel });
      }
      return;
    }
    onSubmit(result.data);
  };

  return (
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
          name="name"
          render={({ field, fieldState }) => (
            <TextInput
              label={copy.nameLabel}
              value={field.value}
              onChangeText={field.onChange}
              placeholder={copy.namePlaceholder}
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
        <Controller
          control={form.control}
          name="sku"
          render={({ field, fieldState }) => (
            <TextInput
              label={copy.skuLabel}
              value={field.value}
              onChangeText={field.onChange}
              placeholder={copy.skuPlaceholder}
              autoCapitalize="characters"
              error={fieldState.error?.message ?? null}
            />
          )}
        />
        <Controller
          control={form.control}
          name="barcode"
          render={({ field, fieldState }) => (
            <TextInput
              label={copy.barcodeLabel}
              value={field.value}
              onChangeText={field.onChange}
              placeholder={copy.barcodePlaceholder}
              error={fieldState.error?.message ?? null}
            />
          )}
        />
        <Controller
          control={form.control}
          name="categoryId"
          render={({ field, fieldState }) => (
            <View className="gap-1">
              <Selector
                label={copy.categoryLabel}
                title={copy.categoryTitle}
                placeholder={copy.categoryPlaceholder}
                options={categoryOptions}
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
          name="baseUnitId"
          render={({ field, fieldState }) => (
            <View className="gap-1">
              <Selector
                label={copy.baseUnitLabel}
                title={copy.baseUnitTitle}
                placeholder={copy.baseUnitPlaceholder}
                options={unitOptions}
                value={field.value || null}
                onSelect={field.onChange}
              />
              <Text className="text-xs text-muted-foreground">{copy.baseUnitDescription}</Text>
              {fieldState.error?.message ? (
                <Text className="text-xs text-destructive">{fieldState.error.message}</Text>
              ) : null}
            </View>
          )}
        />

        <Controller
          control={form.control}
          name="canAssembled"
          render={({ field }) => (
            <ToggleRow
              label={copy.canAssembledLabel}
              value={field.value}
              onChange={field.onChange}
              disabled={isPending}
            />
          )}
        />
        <Controller
          control={form.control}
          name="isReturnable"
          render={({ field }) => (
            <ToggleRow
              label={copy.isReturnableLabel}
              value={field.value}
              onChange={field.onChange}
              disabled={isPending}
            />
          )}
        />
        <Controller
          control={form.control}
          name="isInventoryTracked"
          render={({ field }) => (
            <ToggleRow
              label={copy.isInventoryTrackedLabel}
              value={field.value}
              onChange={field.onChange}
              disabled={isPending}
            />
          )}
        />
        <Controller
          control={form.control}
          name="isBatchTracked"
          render={({ field }) => (
            <ToggleRow
              label={copy.isBatchTrackedLabel}
              description={copy.isBatchTrackedDescription}
              value={field.value}
              onChange={field.onChange}
              disabled={isPending}
            />
          )}
        />
        <Controller
          control={form.control}
          name="isExpiryTracked"
          render={({ field }) => (
            <ToggleRow
              label={copy.isExpiryTrackedLabel}
              description={copy.isExpiryTrackedDescription}
              value={field.value}
              onChange={field.onChange}
              disabled={isPending}
            />
          )}
        />

        <Controller
          control={form.control}
          name="costPrice"
          render={({ field, fieldState }) => (
            <TextInput
              label={copy.costPriceLabel}
              value={field.value}
              onChangeText={field.onChange}
              placeholder={copy.costPricePlaceholder}
              keyboardType="decimal-pad"
              error={fieldState.error?.message ?? null}
            />
          )}
        />
        <Controller
          control={form.control}
          name="sellingPrice"
          render={({ field, fieldState }) => (
            <TextInput
              label={copy.sellingPriceLabel}
              value={field.value}
              onChangeText={field.onChange}
              placeholder={copy.sellingPricePlaceholder}
              keyboardType="decimal-pad"
              error={fieldState.error?.message ?? null}
            />
          )}
        />
        <Controller
          control={form.control}
          name="reorderPoint"
          render={({ field, fieldState }) => (
            <TextInput
              label={copy.reorderPointLabel}
              value={field.value}
              onChangeText={field.onChange}
              placeholder={copy.reorderPointPlaceholder}
              keyboardType="decimal-pad"
              error={fieldState.error?.message ?? null}
            />
          )}
        />
      </ScrollView>
      <View className="border-t border-border bg-card px-4 py-3">
        <Button
          label={isPending ? copy.submittingLabel : copy.submitLabel}
          onPress={form.handleSubmit(handleSubmit)}
          loading={isPending}
          disabled={isPending}
        />
      </View>
    </View>
  );
}
