/**
 * Create vendor bill from a posted receipt — container.
 *
 * Flow (all real endpoints, nothing invented): pick a vendor, then one
 * of their purchase orders, then one of its POSTED receipts; the server
 * prefills the bill with the receipt's unbilled accepted quantity at the
 * receipt value (POST /vendorBill/.../vendor-bills/from-receipt). The
 * bill is created DRAFT; posting is a separate server action and is
 * never done from the phone.
 *
 * Only the container calls `useTranslation` and API hooks; it builds
 * already-translated labels and passes them to the design-system inputs.
 * The feature never navigates: success calls `onSuccess` and the route
 * decides. Online only: vendor bills are not sync-writable (see
 * vendor-bill-api.ts) — the mutation posts via `apiClient` and a failed
 * submit shows the generic error copy.
 */
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useDirtyBackGuard } from '../../../lib/navigation/use-dirty-back-guard';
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
import { todayLocal } from '../../purchase-order-module/lib/format-money';
import {
  usePaymentTerms,
  usePurchaseOrders,
} from '../../purchase-order-module/purchase-order-api';
import { usePurchaseReceipts } from '../../purchase-receipt-module/purchase-receipt-api';
import { useCreateVendorBillFromReceipt } from '../vendor-bill-api';
import { useVendorOptions } from '../vendors/vendor-api';
import { buildVendorBillFromReceiptInput } from '../lib/vendor-bill-draft';
import { serverErrorMessage } from '../../../lib/api-errors';
import { splitFieldIssues } from '../../../lib/validation';

export interface CreateVendorBillFormProps {
  orgId: string;
  /** Created bill. The route decides where to go next. */
  onSuccess?: (billId: string) => void;
  onBack?: () => void;
  /** Prefill, e.g. when opened from a receipt detail ("Create bill"). */
  initialVendorId?: string;
  initialOrderId?: string;
  initialReceiptId?: string;
}

export function CreateVendorBillForm({
  orgId,
  onSuccess,
  onBack,
  initialVendorId,
  initialOrderId,
  initialReceiptId,
}: CreateVendorBillFormProps) {
  const { t } = useTranslation('vendor-bill');
  const { t: tc } = useTranslation('common');
  const { t: tp } = useTranslation('purchase-order');
  const { t: tr } = useTranslation('purchase-receipt');

  const [vendorId, setVendorId] = useState<string | null>(initialVendorId ?? null);
  const [orderId, setOrderId] = useState<string | null>(initialOrderId ?? null);
  const [receiptId, setReceiptId] = useState<string | null>(initialReceiptId ?? null);
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayLocal());
  const [dueDate, setDueDate] = useState('');
  const [paymentTermId, setPaymentTermId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  /** Per-field validation errors, keyed by form field (`vendorId`, `invoiceDate`). */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Warn before discarding the draft on back (hardware or header).
  // The form can open pre-filled from a receipt (initialVendorId /
  // initialOrderId / initialReceiptId), so dirtiness compares against
  // those initials — not empty — and `invoiceDate` defaults to today.
  const [initialDate] = useState(todayLocal);
  const isDirty =
    vendorId !== (initialVendorId ?? null) ||
    orderId !== (initialOrderId ?? null) ||
    receiptId !== (initialReceiptId ?? null) ||
    supplierInvoiceNumber !== '' ||
    invoiceDate !== initialDate ||
    dueDate !== '' ||
    paymentTermId !== null ||
    notes !== '';
  useDirtyBackGuard(isDirty, {
    title: tc('unsavedChanges.title', 'Unsaved changes'),
    message: tc(
      'unsavedChanges.message',
      'You have unsaved changes. Leaving now will discard them.',
    ),
    discardLabel: tc('actions.discard', 'Discard'),
    cancelLabel: tc('actions.cancel', 'Cancel'),
  });

  const vendorsQuery = useVendorOptions(orgId);
  const ordersQuery = usePurchaseOrders(
    orgId,
    { partyId: vendorId ?? undefined },
    { enabled: Boolean(vendorId) },
  );
  const receiptsQuery = usePurchaseReceipts(orgId, orderId ?? '', {
    enabled: Boolean(orderId),
  });
  const paymentTermsQuery = usePaymentTerms(orgId);
  const createMutation = useCreateVendorBillFromReceipt(orgId);

  const vendorOptions: SelectorOption[] = useMemo(
    () =>
      (vendorsQuery.data ?? []).map((option) => ({
        value: option.id,
        label: option.name,
      })),
    [vendorsQuery.data],
  );

  const orderOptions: SelectorOption[] = useMemo(
    () =>
      (ordersQuery.data?.items ?? []).map((order) => ({
        value: order.id,
        label: `${order.number} · ${order.orderDate}`,
      })),
    [ordersQuery.data],
  );

  const receiptOptions: SelectorOption[] = useMemo(
    () =>
      (receiptsQuery.data?.items ?? [])
        .filter((receipt) => receipt.status === 'POSTED')
        .map((receipt) => ({
          value: receipt.id,
          label: `${receipt.number} · ${receipt.receiptDate}`,
        })),
    [receiptsQuery.data],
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

  const submit = () => {
    const built = buildVendorBillFromReceiptInput({
      vendorId,
      receiptId,
      supplierInvoiceNumber,
      invoiceDate,
      dueDate,
      paymentTermId,
      notes,
    });
    if (!built.ok) {
      const split = splitFieldIssues(built.issues, (code) =>
        code === 'required' ? required : null,
      );
      setFieldErrors(split.fieldErrors);
      setSubmitError(split.formError);
      return;
    }
    setFieldErrors({});
    setSubmitError(null);
    createMutation.mutate(built.data, {
      onSuccess: (bill) => {
        showToast(t('vendor-bill:msgs.VENDOR_BILL_CREATED'));
        onSuccess?.(bill.id);
      },
      onError: (error) =>
        setSubmitError(
          serverErrorMessage(error, t, 'vendor-bill') ??
            tc('alertMsgs.unknownError'),
        ),
    });
  };

  return (
    <Screen
      header={
        <AppHeader
          title={t('ui.newFromReceipt')}
          subtitle={t('ui.fromReceipt.description')}
          onBack={onBack}
          backLabel={t('ui.back')}
        />
      }
      footer={
        <Button
          label={
            createMutation.isPending
              ? t('ui.fromReceipt.creating')
              : t('ui.fromReceipt.create')
          }
          loading={createMutation.isPending}
          disabled={!vendorId || !receiptId || createMutation.isPending}
          onPress={submit}
        />
      }
    >
      <View className="gap-4">
        <Card>
          <View className="gap-4">
            <View className="gap-1">
              <Selector
                label={t('ui.supplier')}
                title={t('ui.supplier')}
                placeholder={tc('placeholders.select')}
                options={vendorOptions}
                value={vendorId}
                onSelect={(value) => {
                  setVendorId(value);
                  setOrderId(null);
                  setReceiptId(null);
                }}
              />
              {fieldErrors.vendorId ? (
                <Text className="text-xs text-destructive">{fieldErrors.vendorId}</Text>
              ) : null}
            </View>
            <View className="gap-1">
              <Selector
                label={tp('list.title')}
                title={tp('list.title')}
                placeholder={tc('placeholders.select')}
                options={orderOptions}
                value={orderId}
                disabled={!vendorId}
                onSelect={(value) => {
                  setOrderId(value);
                  setReceiptId(null);
                }}
              />
              {fieldErrors.orderId ? (
                <Text className="text-xs text-destructive">{fieldErrors.orderId}</Text>
              ) : null}
            </View>
            <View className="gap-1">
              <Selector
                label={tr('ui.title')}
                title={tr('ui.title')}
                placeholder={tc('placeholders.select')}
                options={receiptOptions}
                value={receiptId}
                disabled={!orderId}
                onSelect={setReceiptId}
              />
              {fieldErrors.receiptId ? (
                <Text className="text-xs text-destructive">{fieldErrors.receiptId}</Text>
              ) : null}
            </View>
          </View>
        </Card>

        <Card>
          <View className="gap-4">
            <TextInput
              label={t('ui.fromReceipt.invoiceNumber')}
              value={supplierInvoiceNumber}
              onChangeText={setSupplierInvoiceNumber}
              autoCapitalize="none"
              autoCorrect={false}
              error={fieldErrors.supplierInvoiceNumber}
            />
            <TextInput
              label={t('ui.fromReceipt.invoiceDate')}
              value={invoiceDate}
              onChangeText={setInvoiceDate}
              placeholder="YYYY-MM-DD"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="numbers-and-punctuation"
              error={fieldErrors.invoiceDate}
            />
            <TextInput
              label={t('ui.fromReceipt.dueDate')}
              value={dueDate}
              onChangeText={setDueDate}
              placeholder="YYYY-MM-DD"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="numbers-and-punctuation"
              error={fieldErrors.dueDate}
            />
            <View className="gap-1">
              <Selector
                label={t('ui.paymentTerm')}
                title={t('ui.paymentTerm')}
                placeholder={tc('placeholders.select')}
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
            <TextInput
              label={t('ui.notes')}
              value={notes}
              onChangeText={setNotes}
              multiline
              error={fieldErrors.notes}
            />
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
