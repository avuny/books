/**
 * Create sales order form (DRAFT via the sync outbox). Container +
 * pure view, dashboard-module pattern.
 *
 * The form never POSTs a domain endpoint: submit builds a
 * `CreateSalesOrderInput` (contract-validated) and enqueues a
 * `sales_order` create mutation with a client UUIDv7. The server
 * replays it as a real DRAFT row and recomputes totals. The order
 * stays a local draft until the outbox drains.
 *
 * Lines are always in the item's base unit on the phone (the web
 * form's multi-unit picker is deferred — see TODO.md). The location
 * picker lists stockable, active locations of the header warehouse.
 */
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useOrg } from '../../../providers/org-context';
import {
  AppHeader,
  TextInput,
  Button,
  Card,
  ErrorState,
  Screen,
  SearchBar,
  SectionHeader,
  Selector,
  SkeletonCard,
  showToast,
} from '../../../design-system';
import { currencyDigits, fromMinorUnits } from '../../../lib/money';
import { useDirtyBackGuard } from '../../../lib/navigation/use-dirty-back-guard';
import { serverErrorMessage } from '../../../lib/api-errors';
import { splitFieldIssues } from '../../../lib/validation';
import { usePartyOptions } from '../../party-module/party-api';
import {
  fetchItemDetail,
  useItemOptions,
  useLocationTree,
  usePaymentTerms,
  useSalesOrderNumberPreview,
  useWarehouseOptions,
} from '../sales-order-api';
import { useEnqueueSalesOrderCreate } from '../lib/sales-order-sync';
import {
  buildSalesOrderPayload,
  emptySalesOrderLine,
  type SalesOrderFormLine,
  type SalesOrderFormValues,
} from '../lib/build-payload';

export interface CreateSalesOrderFormProps {
  orgId?: string;
  onSuccess?: (clientId: string) => void;
  onCancel?: () => void;
}

export interface CreateSalesOrderCopy {
  title: string;
  description: string;
  currencyNote: string;
  customerLabel: string;
  customerPlaceholder: string;
  orderDateLabel: string;
  expectedDeliveryLabel: string;
  paymentTermLabel: string;
  paymentTermPlaceholder: string;
  warehouseLabel: string;
  customerReferenceLabel: string;
  notesLabel: string;
  linesTitle: string;
  addLineLabel: string;
  removeLineLabel: string;
  itemSearchPlaceholder: string;
  itemLabel: string;
  itemPlaceholder: string;
  locationLabel: string;
  locationPlaceholder: string;
  quantityLabel: string;
  unitPriceLabel: string;
  discountLabel: string;
  discountModeLabel: string;
  discountPercentLabel: string;
  discountAmountLabel: string;
  discountRateLabel: string;
  taxRateLabel: string;
  lineNotesLabel: string;
  saveLabel: string;
  savingLabel: string;
  cancelLabel: string;
  noLinesError: string;
  invalidMoneyError: string;
  invalidRateError: string;
  rateConflictError: string;
  requiredError: string;
  errorMessage: string;
  retryLabel: string;
}

export interface PickerOption {
  value: string;
  label: string;
}

export function CreateSalesOrderFormView({
  copy,
  values,
  customerOptions,
  itemOptions,
  warehouseOptions,
  locationOptions,
  paymentTermOptions,
  customerSearch,
  itemSearch,
  fieldErrors,
  submitError,
  isSubmitting,
  onChange,
  onLineChange,
  onAddLine,
  onRemoveLine,
  onSelectItem,
  onCustomerSearchChange,
  onItemSearchChange,
  onSubmit,
  onCancel,
}: {
  copy: CreateSalesOrderCopy;
  values: SalesOrderFormValues;
  customerOptions: PickerOption[];
  itemOptions: PickerOption[];
  warehouseOptions: PickerOption[];
  locationOptions: PickerOption[];
  paymentTermOptions: PickerOption[];
  customerSearch: string;
  itemSearch: string;
  /** Per-field validation errors, keyed by form field (`partyId`, `lines.0.unitPrice`). */
  fieldErrors: Record<string, string>;
  submitError: string | null;
  isSubmitting: boolean;
  onChange: (patch: Partial<SalesOrderFormValues>) => void;
  onLineChange: (index: number, patch: Partial<SalesOrderFormLine>) => void;
  onAddLine: () => void;
  onRemoveLine: (index: number) => void;
  onSelectItem: (index: number, itemId: string) => void;
  onCustomerSearchChange: (text: string) => void;
  onItemSearchChange: (text: string) => void;
  onSubmit: () => void;
  onCancel?: () => void;
}) {
  return (
    <Screen
      testID="create-sales-order-screen"
      header={
        <AppHeader
          title={copy.title}
          subtitle={`${copy.description} ${copy.currencyNote}`}
          onBack={onCancel}
          backLabel={copy.cancelLabel}
        />
      }
      footer={
        <View className="gap-2">
          <Button
            label={isSubmitting ? copy.savingLabel : copy.saveLabel}
            loading={isSubmitting}
            onPress={onSubmit}
            testID="sales-order-submit"
          />
          {onCancel ? (
            <Button
              label={copy.cancelLabel}
              variant="ghost"
              onPress={onCancel}
              testID="sales-order-cancel"
            />
          ) : null}
        </View>
      }
    >
      <View className="gap-4">
        <Card>
          <View className="gap-3">
            <SearchBar
              value={customerSearch}
              onChangeText={onCustomerSearchChange}
              placeholder={copy.customerPlaceholder}
              testID="sales-order-customer-search"
            />
            <View className="gap-1">
              <Selector
                label={copy.customerLabel}
                title={copy.customerLabel}
                placeholder={copy.customerPlaceholder}
                options={customerOptions}
                value={values.partyId || null}
                onSelect={(value) => onChange({ partyId: value })}
                searchable={false}
                testID="sales-order-customer-selector"
              />
              {fieldErrors.partyId ? (
                <Text className="text-xs text-destructive">{fieldErrors.partyId}</Text>
              ) : null}
            </View>
            <TextInput
              label={copy.orderDateLabel}
              value={values.orderDate}
              onChangeText={(text) => onChange({ orderDate: text })}
              placeholder="YYYY-MM-DD"
              autoCapitalize="none"
              keyboardType="numbers-and-punctuation"
              error={fieldErrors.orderDate}
              testID="sales-order-date"
            />
            <TextInput
              label={copy.expectedDeliveryLabel}
              value={values.requestedDeliveryDate}
              onChangeText={(text) =>
                onChange({ requestedDeliveryDate: text })
              }
              placeholder="YYYY-MM-DD"
              autoCapitalize="none"
              keyboardType="numbers-and-punctuation"
              error={fieldErrors.requestedDeliveryDate}
              testID="sales-order-delivery-date"
            />
            <View className="gap-1">
              <Selector
                label={copy.paymentTermLabel}
                title={copy.paymentTermLabel}
                placeholder={copy.paymentTermPlaceholder}
                options={paymentTermOptions}
                value={values.paymentTermId || null}
                onSelect={(value) => onChange({ paymentTermId: value })}
                testID="sales-order-payment-term-selector"
              />
              {fieldErrors.paymentTermId ? (
                <Text className="text-xs text-destructive">{fieldErrors.paymentTermId}</Text>
              ) : null}
            </View>
            <View className="gap-1">
              <Selector
                label={copy.warehouseLabel}
                title={copy.warehouseLabel}
                placeholder={copy.warehouseLabel}
                options={warehouseOptions}
                value={values.warehouseId || null}
                onSelect={(value) =>
                  onChange({
                    warehouseId: value,
                    lines: values.lines.map((l) => ({
                      ...l,
                      locationId: '',
                      locationName: '',
                    })),
                  })
                }
                testID="sales-order-warehouse-selector"
              />
              {fieldErrors.warehouseId ? (
                <Text className="text-xs text-destructive">{fieldErrors.warehouseId}</Text>
              ) : null}
            </View>
            <TextInput
              label={copy.customerReferenceLabel}
              value={values.customerReference}
              onChangeText={(text) => onChange({ customerReference: text })}
              error={fieldErrors.customerReference}
              testID="sales-order-reference"
            />
            <TextInput
              label={copy.notesLabel}
              value={values.notes}
              onChangeText={(text) => onChange({ notes: text })}
              error={fieldErrors.notes}
              multiline
              testID="sales-order-notes"
            />
          </View>
        </Card>

        <View className="gap-2">
          <SectionHeader
            title={copy.linesTitle}
            actionLabel={copy.addLineLabel}
            onActionPress={onAddLine}
          />
          <SearchBar
            value={itemSearch}
            onChangeText={onItemSearchChange}
            placeholder={copy.itemSearchPlaceholder}
            testID="sales-order-item-search"
          />
          {values.lines.map((line, index) => (
            <Card key={index}>
              <View className="gap-3">
                <View className="gap-1">
                  <Selector
                    label={copy.itemLabel}
                    title={copy.itemLabel}
                    placeholder={copy.itemPlaceholder}
                    options={itemOptions}
                    value={line.itemId || null}
                    onSelect={(value) => onSelectItem(index, value)}
                    searchable={false}
                    testID={`sales-order-line-${index}-item`}
                  />
                  {fieldErrors[`lines.${index}.itemId`] ? (
                    <Text className="text-xs text-destructive">{fieldErrors[`lines.${index}.itemId`]}</Text>
                  ) : null}
                </View>
                <View className="gap-1">
                  <Selector
                    label={copy.locationLabel}
                    title={copy.locationLabel}
                    placeholder={copy.locationPlaceholder}
                    options={locationOptions}
                    value={line.locationId || null}
                    onSelect={(value) =>
                      onLineChange(index, {
                        locationId: value,
                        locationName:
                          locationOptions.find((o) => o.value === value)
                            ?.label ?? '',
                      })
                    }
                    testID={`sales-order-line-${index}-location`}
                  />
                  {fieldErrors[`lines.${index}.locationId`] ? (
                    <Text className="text-xs text-destructive">{fieldErrors[`lines.${index}.locationId`]}</Text>
                  ) : null}
                </View>
                <View className="flex-row gap-3">
                  <View className="flex-1">
                    <TextInput
                      label={copy.quantityLabel}
                      value={line.orderedQty}
                      onChangeText={(text) =>
                        onLineChange(index, { orderedQty: text })
                      }
                      keyboardType="decimal-pad"
                      error={fieldErrors[`lines.${index}.orderedQty`]}
                      testID={`sales-order-line-${index}-qty`}
                    />
                  </View>
                  <View className="flex-1">
                    <TextInput
                      label={`${copy.unitPriceLabel}${line.unitSymbol ? ` (${line.unitSymbol})` : ''}`}
                      value={line.unitPrice}
                      onChangeText={(text) =>
                        onLineChange(index, { unitPrice: text })
                      }
                      keyboardType="decimal-pad"
                      error={fieldErrors[`lines.${index}.unitPrice`]}
                      testID={`sales-order-line-${index}-price`}
                    />
                  </View>
                </View>
                <Selector
                  label={copy.discountModeLabel}
                  title={copy.discountModeLabel}
                  placeholder={copy.discountPercentLabel}
                  options={[
                    { value: 'percent', label: copy.discountPercentLabel },
                    { value: 'amount', label: copy.discountAmountLabel },
                  ]}
                  value={line.discountMode ?? 'percent'}
                  onSelect={(value) =>
                    onLineChange(index, {
                      discountMode: value as 'percent' | 'amount',
                    })
                  }
                  testID={`sales-order-line-${index}-discount-mode`}
                />
                {line.discountMode === 'amount' ? (
                  <TextInput
                    label={copy.discountLabel}
                    value={line.discountAmount}
                    onChangeText={(text) =>
                      onLineChange(index, { discountAmount: text })
                    }
                    keyboardType="decimal-pad"
                    error={fieldErrors[`lines.${index}.discountAmount`]}
                    testID={`sales-order-line-${index}-discount-amount`}
                  />
                ) : (
                  <TextInput
                    label={copy.discountRateLabel}
                    value={line.discountRate}
                    onChangeText={(text) =>
                      onLineChange(index, { discountRate: text })
                    }
                    keyboardType="decimal-pad"
                    error={fieldErrors[`lines.${index}.discountRate`]}
                    testID={`sales-order-line-${index}-discount-rate`}
                  />
                )}
                <TextInput
                  label={copy.taxRateLabel}
                  value={line.taxRate}
                  onChangeText={(text) => onLineChange(index, { taxRate: text })}
                  keyboardType="decimal-pad"
                  error={fieldErrors[`lines.${index}.taxRate`]}
                  testID={`sales-order-line-${index}-tax-rate`}
                />
                <TextInput
                  label={copy.lineNotesLabel}
                  value={line.notes}
                  onChangeText={(text) => onLineChange(index, { notes: text })}
                  error={fieldErrors[`lines.${index}.notes`]}
                  testID={`sales-order-line-${index}-notes`}
                />
                <Button
                  label={copy.removeLineLabel}
                  variant="ghost"
                  onPress={() => onRemoveLine(index)}
                  testID={`sales-order-line-${index}-remove`}
                />
              </View>
            </Card>
          ))}
        </View>

        {submitError ? (
          <Text className="text-sm text-destructive">{submitError}</Text>
        ) : null}
      </View>
    </Screen>
  );
}

export function CreateSalesOrderForm({
  orgId: orgIdProp,
  onSuccess,
  onCancel,
}: CreateSalesOrderFormProps) {
  const { t } = useTranslation();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const [values, setValues] = useState<SalesOrderFormValues>({
    partyId: '',
    orderDate: '',
    requestedDeliveryDate: '',
    paymentTermId: '',
    warehouseId: '',
    customerReference: '',
    notes: '',
    lines: [emptySalesOrderLine()],
  });
  const [customerSearch, setCustomerSearch] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const preview = useSalesOrderNumberPreview(effectiveOrgId ?? '', {
    enabled: effectiveOrgId !== null,
  });
  const customers = usePartyOptions(
    effectiveOrgId ?? '',
    'CUSTOMER',
    customerSearch || undefined,
    { enabled: effectiveOrgId !== null },
  );
  const items = useItemOptions(effectiveOrgId ?? '', itemSearch, {
    enabled: effectiveOrgId !== null,
  });
  const warehouses = useWarehouseOptions(effectiveOrgId ?? '', {
    enabled: effectiveOrgId !== null,
  });
  const locations = useLocationTree(
    effectiveOrgId ?? '',
    values.warehouseId || null,
    { enabled: effectiveOrgId !== null },
  );

  // Warn before discarding the draft on back (hardware or header).
  // Dirty = any field differs from its empty default. The preview
  // defaults `orderDate` to the org-local today once it loads, so
  // that value — not '' — is the orderDate baseline; a line counts
  // as dirty when it differs from the single empty line.
  const isDirty =
    values.partyId !== '' ||
    (values.orderDate !== '' && values.orderDate !== preview.data?.today) ||
    values.requestedDeliveryDate !== '' ||
    values.paymentTermId !== '' ||
    values.warehouseId !== '' ||
    values.customerReference !== '' ||
    values.notes !== '' ||
    JSON.stringify(values.lines) !==
      JSON.stringify([emptySalesOrderLine()]);
  useDirtyBackGuard(isDirty, {
    title: t('common:unsavedChanges.title'),
    message: t(
      'common:unsavedChanges.message',
    ),
    discardLabel: t('common:actions.discard'),
    cancelLabel: t('common:actions.cancel', 'Cancel'),
  });
  const terms = usePaymentTerms(effectiveOrgId ?? '', {
    enabled: effectiveOrgId !== null,
  });
  const enqueue = useEnqueueSalesOrderCreate(effectiveOrgId ?? '');

  const currency = preview.data?.currency ?? 'USD';
  const digits = currencyDigits(currency);

  const copy: CreateSalesOrderCopy = {
    title: t('sales-order:form.title'),
    description: t('sales-order:form.description'),
    currencyNote: t('sales-order:form.currencyNote').replace(
      '{currency}',
      currency,
    ),
    customerLabel: t('sales-order:form.customer'),
    customerPlaceholder: t('sales-order:form.customerPlaceholder'),
    orderDateLabel: t('sales-order:form.orderDate'),
    expectedDeliveryLabel: t('sales-order:form.expectedDelivery'),
    paymentTermLabel: t('sales-order:form.paymentTerm'),
    paymentTermPlaceholder: t('sales-order:form.paymentTermPlaceholder'),
    warehouseLabel: t('sales-order:form.warehouse'),
    customerReferenceLabel: t('sales-order:form.customerReference'),
    notesLabel: t('sales-order:form.notes'),
    linesTitle: t('sales-order:form.linesTitle'),
    addLineLabel: t('sales-order:form.addLine'),
    removeLineLabel: t('sales-order:form.removeLine'),
    itemSearchPlaceholder: t('sales-order:list.searchPlaceholder'),
    itemLabel: t('sales-order:lineFields.item'),
    itemPlaceholder: t('sales-order:form.itemPlaceholder'),
    locationLabel: t('sales-order:lineFields.location'),
    locationPlaceholder: t('sales-order:form.locationPlaceholder'),
    quantityLabel: t('sales-order:form.quantity'),
    unitPriceLabel: t('sales-order:form.unitPrice'),
    discountLabel: t('sales-order:form.discount'),
    discountModeLabel: t('sales-order:form.discountMode'),
    discountPercentLabel: t('sales-order:form.discountModePercent'),
    discountAmountLabel: t('sales-order:form.discountModeAmount'),
    discountRateLabel: t('sales-order:form.discountRate'),
    taxRateLabel: t('sales-order:form.taxRate'),
    lineNotesLabel: t('sales-order:form.lineNotes'),
    saveLabel: t('sales-order:form.save'),
    savingLabel: t('sales-order:form.saving'),
    cancelLabel: t('sales-order:form.cancel'),
    noLinesError: t('sales-order:form.noLines'),
    invalidMoneyError: t('sales-order:form.invalidMoney'),
    invalidRateError: t('sales-order:form.invalidRate'),
    rateConflictError: t('sales-order:form.rateConflict'),
    requiredError: t('common:validation.required'),
    errorMessage: t('common:alertMsgs.unknownError'),
    retryLabel: t('dashboard:ui.retry'),
  };

  // Default the order date to the org-local today from the preview.
  // The preview loads once; the user can still edit the date after.
  useEffect(() => {
    if (preview.data && !values.orderDate) {
      setValues((prev) =>
        prev.orderDate ? prev : { ...prev, orderDate: preview.data.today },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview.data]);

  if (orgCtx.isLoading || preview.isPending) {
    return (
      <Screen testID="create-sales-order-screen">
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId || preview.isError) {
    return (
      <Screen testID="create-sales-order-screen">
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={() => {
            orgCtx.refetch();
            void preview.refetch();
          }}
        />
      </Screen>
    );
  }

  const handleChange = (patch: Partial<SalesOrderFormValues>) => {
    setValues((prev) => ({ ...prev, ...patch }));
    setFieldErrors({});
    setSubmitError(null);
  };

  const handleLineChange = (index: number, patch: Partial<SalesOrderFormLine>) => {
    setValues((prev) => ({
      ...prev,
      lines: prev.lines.map((line, i) =>
        i === index ? { ...line, ...patch } : line,
      ),
    }));
    setFieldErrors({});
    setSubmitError(null);
  };

  const handleSelectItem = useCallback(
    async (index: number, itemId: string) => {
      if (!effectiveOrgId) return;
      const name =
        items.data?.items.find((o) => o.id === itemId)?.name ?? '';
      handleLineChange(index, {
        itemId,
        itemName: name,
      });
      try {
        const item = await fetchItemDetail(effectiveOrgId, itemId);
        handleLineChange(index, {
          unitId: item.baseUnit.id,
          unitSymbol: item.baseUnit.symbol,
          unitPrice: item.sellingPrice
            ? fromMinorUnits(item.sellingPrice, digits)
            : '',
        });
      } catch {
        // The item stays picked with an empty unit/price; the server
        // re-validates on replay and the failure is visible there.
        // The form does not block on a failed detail fetch.
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [effectiveOrgId, items.data, digits],
  );

  const handleSubmit = () => {
    const built = buildSalesOrderPayload(values, digits);
    if (!built.ok) {
      const split = splitFieldIssues(built.issues, (code) => {
        switch (code) {
          case 'no-lines':
            return copy.noLinesError;
          case 'invalid-money':
            return copy.invalidMoneyError;
          case 'invalid-rate':
            return copy.invalidRateError;
          case 'rate-conflict':
            return copy.rateConflictError;
          case 'required':
            return copy.requiredError;
          default:
            return null;
        }
      });
      setFieldErrors(split.fieldErrors);
      setSubmitError(split.formError);
      return;
    }
    setFieldErrors({});
    setSubmitError(null);
    enqueue.mutate(built.data, {
      onSuccess: ({ clientId }) => {
        showToast(t('sales-order:msgs.SALES_ORDER_CREATED'));
        onSuccess?.(clientId);
      },
      onError: (error) =>
        setSubmitError(
          serverErrorMessage(error, t, 'sales-order') ?? copy.errorMessage,
        ),
    });
  };

  const locationOptions: PickerOption[] = (locations.data?.items ?? [])
    .filter((loc) => loc.isActive && loc.isStockable)
    .map((loc) => ({ value: loc.id, label: loc.name }));

  return (
    <CreateSalesOrderFormView
      copy={copy}
      values={values}
      customerOptions={(customers.data?.items ?? []).map((o) => ({
        value: o.id,
        label: o.name,
      }))}
      itemOptions={(items.data?.items ?? []).map((o) => ({
        value: o.id,
        label: o.name,
      }))}
      warehouseOptions={(warehouses.data?.items ?? []).map((o) => ({
        value: o.id,
        label: o.name,
      }))}
      locationOptions={locationOptions}
      paymentTermOptions={(terms.data?.items ?? [])
        .filter((term) => term.isActive)
        .map((term) => ({ value: term.id, label: term.name }))}
      customerSearch={customerSearch}
      itemSearch={itemSearch}
      fieldErrors={fieldErrors}
      submitError={submitError}
      isSubmitting={enqueue.isPending}
      onChange={handleChange}
      onLineChange={handleLineChange}
      onAddLine={() =>
        setValues((prev) => ({
          ...prev,
          lines: [...prev.lines, emptySalesOrderLine()],
        }))
      }
      onRemoveLine={(index) =>
        setValues((prev) => ({
          ...prev,
          lines: prev.lines.filter((_, i) => i !== index),
        }))
      }
      onSelectItem={handleSelectItem}
      onCustomerSearchChange={setCustomerSearch}
      onItemSearchChange={setItemSearch}
      onSubmit={handleSubmit}
      onCancel={onCancel}
    />
  );
}
