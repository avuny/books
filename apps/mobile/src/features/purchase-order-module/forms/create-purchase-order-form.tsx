/**
 * Create purchase order — container.
 *
 * Header (vendor, order date, expected delivery, payment term,
 * warehouse, supplier reference, notes) plus a line editor: each line
 * picks an item (its base unit is the line unit — the item list DTO
 * carries no other units of the collection; ordering in a non-base unit
 * is web-only for now, see TODO.md), a usable location in the chosen
 * warehouse, a quantity and a unit price. The order is created DRAFT;
 * confirming is a separate server action and is never done from the
 * phone.
 *
 * Only the container calls `useTranslation` and API hooks; it builds
 * already-translated labels and passes them to the design-system inputs.
 * The feature never navigates: success calls `onSuccess` and the route
 * decides. Online only: purchase orders are not sync-writable (see
 * purchase-order-api.ts) — the mutation posts via `apiClient`.
 */
import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { UNIT_QUANTITY_PATTERN } from '@avuny/contracts/unit';
import {
  AppHeader,
  Button,
  Card,
  Screen,
  Selector,
  TextInput,
  showToast,
  type SelectorOption,
} from '../../../design-system';
import {
  isValidMajorAmount,
  todayLocal,
} from '../lib/format-money';
import {
  buildPurchaseOrderInput,
  type PurchaseOrderLineDraft,
} from '../lib/purchase-order-draft';
import { serverErrorMessage } from '../../../lib/api-errors';
import { useDirtyBackGuard } from '../../../lib/navigation/use-dirty-back-guard';
import { splitFieldIssues } from '../../../lib/validation';
import {
  useCreatePurchaseOrder,
  useItems,
  useLocations,
  usePaymentTerms,
  usePurchaseOrderNumberPreview,
  useWarehouses,
} from '../purchase-order-api';
import { useVendorOptions } from '../../vendor-bill-module/vendors/vendor-api';

export interface CreatePurchaseOrderFormProps {
  orgId: string;
  /** Created order. The route decides where to go next. */
  onSuccess?: (orderId: string) => void;
  onBack?: () => void;
}

interface DraftLine extends PurchaseOrderLineDraft {
  key: string;
  itemName: string;
  unitSymbol: string;
  locationName: string;
}

let lineKey = 0;
const nextLineKey = () => `line-${++lineKey}`;

export function CreatePurchaseOrderForm({
  orgId,
  onSuccess,
  onBack,
}: CreatePurchaseOrderFormProps) {
  const { t } = useTranslation('purchase-order');
  const { t: tc } = useTranslation('common');

  const [vendorId, setVendorId] = useState<string | null>(null);
  const [orderDate, setOrderDate] = useState(todayLocal());
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [paymentTermId, setPaymentTermId] = useState<string | null>(null);
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [supplierReference, setSupplierReference] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [draftItemId, setDraftItemId] = useState<string | null>(null);
  const [draftLocationId, setDraftLocationId] = useState<string | null>(null);
  const [draftQty, setDraftQty] = useState('');
  const [draftPrice, setDraftPrice] = useState('');
  const [draftTaxPct, setDraftTaxPct] = useState('');
  /** Per-field validation errors, keyed by form field (`vendorId`, `lines.0.unitPrice`). */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  /** Errors on the not-yet-added draft line. */
  const [draftErrors, setDraftErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Warn before discarding the draft on back (hardware or header).
  // `orderDate` defaults to today; the half-filled draft row counts
  // as dirty too — the user typed into it.
  const [initialDate] = useState(todayLocal);
  const isDirty =
    vendorId !== null ||
    orderDate !== initialDate ||
    expectedDeliveryDate !== '' ||
    paymentTermId !== null ||
    warehouseId !== null ||
    supplierReference !== '' ||
    notes !== '' ||
    lines.length > 0 ||
    draftItemId !== null ||
    draftLocationId !== null ||
    draftQty !== '' ||
    draftPrice !== '' ||
    draftTaxPct !== '';
  useDirtyBackGuard(isDirty, {
    title: tc('unsavedChanges.title', 'Unsaved changes'),
    message: tc(
      'unsavedChanges.message',
      'You have unsaved changes. Leaving now will discard them.',
    ),
    discardLabel: tc('actions.discard', 'Discard'),
    cancelLabel: tc('actions.cancel', 'Cancel'),
  });

  const previewQuery = usePurchaseOrderNumberPreview(orgId);
  const vendorsQuery = useVendorOptions(orgId);
  const itemsQuery = useItems(orgId);
  const warehousesQuery = useWarehouses(orgId);
  const locationsQuery = useLocations(orgId, warehouseId);
  const paymentTermsQuery = usePaymentTerms(orgId);
  const createMutation = useCreatePurchaseOrder(orgId);

  const currency = previewQuery.data?.currency ?? 'USD';

  // Org-local today for the order date default (the preview carries it;
  // the device date is the fallback, never UTC).
  useEffect(() => {
    if (previewQuery.data?.today) setOrderDate(previewQuery.data.today);
  }, [previewQuery.data?.today]);

  // Default warehouse: the org's default, else the first active one.
  useEffect(() => {
    if (warehouseId || !warehousesQuery.data) return;
    const fallback =
      warehousesQuery.data.find((w) => w.isDefault) ?? warehousesQuery.data[0];
    if (fallback) setWarehouseId(fallback.id);
  }, [warehousesQuery.data, warehouseId]);

  const vendorOptions: SelectorOption[] = useMemo(
    () =>
      (vendorsQuery.data ?? []).map((option) => ({
        value: option.id,
        label: option.name,
      })),
    [vendorsQuery.data],
  );

  const itemOptions: SelectorOption[] = useMemo(
    () =>
      (itemsQuery.data ?? []).map((item) => ({
        value: item.id,
        label: item.sku ? `${item.name} · ${item.sku}` : item.name,
      })),
    [itemsQuery.data],
  );

  const warehouseOptions: SelectorOption[] = useMemo(
    () =>
      (warehousesQuery.data ?? []).map((warehouse) => ({
        value: warehouse.id,
        label: warehouse.name,
      })),
    [warehousesQuery.data],
  );

  const locationOptions: SelectorOption[] = useMemo(
    () =>
      (locationsQuery.data ?? []).map((location) => ({
        value: location.id,
        label: location.fullCode,
      })),
    [locationsQuery.data],
  );

  const paymentTermOptions: SelectorOption[] = useMemo(
    () => [
      { value: '', label: tc('placeholders.select') },
      ...(paymentTermsQuery.data ?? []).map((term) => ({
        value: term.id,
        label: term.name,
      })),
    ],
    [paymentTermsQuery.data, tc],
  );

  const required = tc('validation.required');

  const addLine = () => {
    const errors: Record<string, string> = {};
    const item = (itemsQuery.data ?? []).find((i) => i.id === draftItemId);
    const location = (locationsQuery.data ?? []).find(
      (l) => l.id === draftLocationId,
    );
    if (!item) errors.draftItemId = required;
    if (!location) errors.draftLocationId = required;
    if (!UNIT_QUANTITY_PATTERN.test(draftQty) || Number(draftQty) <= 0) {
      errors.draftQty = t('form.invalidMoney');
    }
    if (!isValidMajorAmount(draftPrice, currency)) {
      errors.draftPrice = t('form.invalidMoney');
    }
    const taxPct = draftTaxPct.trim() === '' ? 0 : Number(draftTaxPct);
    if (
      !Number.isFinite(taxPct) ||
      taxPct < 0 ||
      taxPct > 100 ||
      !Number.isInteger(taxPct * 100)
    ) {
      errors.draftTaxPct = t('form.invalidRate');
    }
    if (Object.keys(errors).length > 0) {
      setDraftErrors(errors);
      return;
    }
    if (!item || !location) {
      setDraftErrors(errors);
      return;
    }
    setDraftErrors({});
    setLines((current) => [
      ...current,
      {
        key: nextLineKey(),
        itemId: item.id,
        itemName: item.name,
        unitId: item.baseUnit.id,
        unitSymbol: item.baseUnit.symbol,
        locationId: location.id,
        locationName: location.fullCode,
        orderedQty: draftQty,
        unitPriceMajor: draftPrice,
        taxRateBps: Math.round(taxPct * 100),
      },
    ]);
    setDraftItemId(null);
    setDraftLocationId(null);
    setDraftQty('');
    setDraftPrice('');
    setDraftTaxPct('');
  };

  const submit = () => {
    const built = buildPurchaseOrderInput(
      {
        vendorId,
        orderDate,
        expectedDeliveryDate,
        paymentTermId,
        warehouseId,
        supplierReference,
        notes,
        lines,
      },
      currency,
    );
    if (!built.ok) {
      const split = splitFieldIssues(built.issues, (code) => {
        switch (code) {
          case 'required':
            return required;
          case 'no-lines':
            return t('form.noLines');
          case 'invalid-money':
            return t('form.invalidMoney');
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
    createMutation.mutate(built.data, {
      onSuccess: (order) => {
        showToast(t('purchase-order:msgs.PURCHASE_ORDER_CREATED'));
        onSuccess?.(order.id);
      },
      onError: (error) =>
        setSubmitError(
          serverErrorMessage(error, t, 'purchase-order') ??
            tc('alertMsgs.unknownError'),
        ),
    });
  };

  return (
    <Screen
      header={
        <AppHeader
          title={t('form.title')}
          subtitle={t('form.description')}
          onBack={onBack}
          backLabel={t('actions.back')}
        />
      }
      footer={
        <Button
          label={
            createMutation.isPending ? t('form.saving') : t('form.save')
          }
          loading={createMutation.isPending}
          disabled={!vendorId || !warehouseId || lines.length === 0 || createMutation.isPending}
          onPress={submit}
        />
      }
    >
      <View className="gap-4">
        <Card>
          <View className="gap-4">
            <View className="gap-1">
              <Selector
                label={t('form.supplier')}
                title={t('form.supplier')}
                placeholder={t('form.supplierPlaceholder')}
                options={vendorOptions}
                value={vendorId}
                onSelect={setVendorId}
              />
              {fieldErrors.vendorId ? (
                <Text className="text-xs text-destructive">{fieldErrors.vendorId}</Text>
              ) : null}
            </View>
            <TextInput
              label={t('form.orderDate')}
              value={orderDate}
              onChangeText={setOrderDate}
              placeholder="YYYY-MM-DD"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="numbers-and-punctuation"
              error={fieldErrors.orderDate}
            />
            <TextInput
              label={t('form.expectedDelivery')}
              value={expectedDeliveryDate}
              onChangeText={setExpectedDeliveryDate}
              placeholder="YYYY-MM-DD"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="numbers-and-punctuation"
              error={fieldErrors.expectedDeliveryDate}
            />
            <View className="gap-1">
              <Selector
                label={t('form.paymentTerm')}
                title={t('form.paymentTerm')}
                placeholder={t('form.paymentTermPlaceholder')}
                options={paymentTermOptions}
                value={paymentTermId ?? ''}
                onSelect={(value) =>
                  setPaymentTermId(value === '' ? null : value)
                }
              />
              {fieldErrors.paymentTermId ? (
                <Text className="text-xs text-destructive">{fieldErrors.paymentTermId}</Text>
              ) : null}
            </View>
            <View className="gap-1">
              <Selector
                label={t('form.warehouse')}
                title={t('form.warehouse')}
                placeholder={tc('placeholders.select')}
                options={warehouseOptions}
                value={warehouseId}
                onSelect={(value) => {
                  setWarehouseId(value);
                  setDraftLocationId(null);
                }}
              />
              {fieldErrors.warehouseId ? (
                <Text className="text-xs text-destructive">{fieldErrors.warehouseId}</Text>
              ) : null}
            </View>
            <TextInput
              label={t('form.supplierReference')}
              value={supplierReference}
              onChangeText={setSupplierReference}
              autoCapitalize="none"
              autoCorrect={false}
              error={fieldErrors.supplierReference}
            />
            <TextInput
              label={t('form.notes')}
              value={notes}
              onChangeText={setNotes}
              multiline
              error={fieldErrors.notes}
            />
          </View>
        </Card>

        <Card>
          <View className="gap-4">
            <Text className="text-base font-semibold text-foreground">
              {t('form.linesTitle')}
            </Text>
            {lines.map((line, index) => (
              <View
                key={line.key}
                className="gap-1"
              >
                <View className="flex-row items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
                  <View className="min-w-0 flex-1">
                    <Text numberOfLines={1} className="text-base font-medium text-foreground">
                      {line.itemName}
                    </Text>
                    <Text numberOfLines={1} className="text-sm text-muted-foreground">
                      {`${line.orderedQty} ${line.unitSymbol} · ${line.locationName} · ${line.unitPriceMajor} ${currency}`}
                    </Text>
                  </View>
                  <Button
                    label={tc('actions.delete')}
                    variant="ghost"
                    size="sm"
                    onPress={() =>
                      setLines((current) =>
                        current.filter((l) => l.key !== line.key),
                      )
                    }
                  />
                </View>
                {fieldErrors[`lines.${index}.orderedQty`] ||
                fieldErrors[`lines.${index}.unitPrice`] ||
                fieldErrors[`lines.${index}.itemId`] ||
                fieldErrors[`lines.${index}.locationId`] ? (
                  <Text className="text-xs text-destructive">
                    {fieldErrors[`lines.${index}.orderedQty`] ??
                      fieldErrors[`lines.${index}.unitPrice`] ??
                      fieldErrors[`lines.${index}.itemId`] ??
                      fieldErrors[`lines.${index}.locationId`]}
                  </Text>
                ) : null}
              </View>
            ))}
            <View className="gap-1">
              <Selector
                label={t('lineFields.item')}
                title={t('lineFields.item')}
                placeholder={t('form.itemPlaceholder')}
                options={itemOptions}
                value={draftItemId}
                onSelect={setDraftItemId}
              />
              {draftErrors.draftItemId ? (
                <Text className="text-xs text-destructive">{draftErrors.draftItemId}</Text>
              ) : null}
            </View>
            <View className="gap-1">
              <Selector
                label={t('lineFields.location')}
                title={t('lineFields.location')}
                placeholder={t('form.locationPlaceholder')}
                options={locationOptions}
                value={draftLocationId}
                disabled={!warehouseId}
                onSelect={setDraftLocationId}
              />
              {draftErrors.draftLocationId ? (
                <Text className="text-xs text-destructive">{draftErrors.draftLocationId}</Text>
              ) : null}
            </View>
            <TextInput
              label={t('form.quantity')}
              value={draftQty}
              onChangeText={setDraftQty}
              keyboardType="decimal-pad"
              autoCapitalize="none"
              autoCorrect={false}
              error={draftErrors.draftQty}
            />
            <TextInput
              label={t('form.unitPrice')}
              value={draftPrice}
              onChangeText={setDraftPrice}
              keyboardType="decimal-pad"
              autoCapitalize="none"
              autoCorrect={false}
              error={draftErrors.draftPrice}
            />
            <TextInput
              label={t('form.taxRate')}
              value={draftTaxPct}
              onChangeText={setDraftTaxPct}
              placeholder="0"
              keyboardType="decimal-pad"
              autoCapitalize="none"
              autoCorrect={false}
              error={draftErrors.draftTaxPct}
            />
            <Button
              label={t('form.addLine')}
              variant="secondary"
              onPress={addLine}
            />
            {lines.length === 0 ? (
              <Text className="text-sm text-muted-foreground">
                {t('form.noLines')}
              </Text>
            ) : null}
          </View>
        </Card>

        {submitError ? (
          <Text accessibilityRole="alert" className="text-sm text-destructive">
            {submitError}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}
