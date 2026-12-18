/**
 * Record vendor payment — container.
 *
 * Flow: pick a vendor, then apply the payment to their POSTED bills with
 * money still outstanding (one allocation per bill, each amount capped
 * at that bill's outstanding amount). The payment amount is the sum of
 * the allocations; the server derives it, the phone never types a
 * separate total. The payment is created DRAFT — it is a record, not
 * money moved: posting (which allocates the money and writes the
 * journal) is a separate server action and is never called from the
 * phone.
 *
 * Only the container calls `useTranslation` and API hooks; it builds
 * already-translated labels and passes them to the design-system inputs.
 * The feature never navigates: success calls `onSuccess` and the route
 * decides. Online only: vendor payments are not sync-writable (see
 * vendor-payment-api.ts) — the mutation posts via `apiClient`.
 *
 * Currency: a payment has one currency, taken from the first allocated
 * bill; once an allocation exists the bill picker only offers bills in
 * that currency.
 */
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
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
import { useDirtyBackGuard } from '../../../lib/navigation/use-dirty-back-guard';
import {
  formatMinorAmount,
  isValidDateString,
  isValidMajorAmount,
  majorToMinor,
  minorToMajor,
  todayLocal,
} from '../../purchase-order-module/lib/format-money';
import { useVendorBills } from '../../vendor-bill-module/vendor-bill-api';
import {
  useVendor,
  useVendorOptions,
} from '../../vendor-bill-module/vendors/vendor-api';
import {
  isPayableBill,
  useCreateVendorPayment,
} from '../vendor-payment-api';
import { useLocale } from '../../../i18n/use-locale';
import type { VendorPaymentMethod } from '../types';
import {
  buildVendorPaymentInput,
  type VendorPaymentAllocationDraft,
} from '../lib/vendor-payment-draft';
import { serverErrorMessage } from '../../../lib/api-errors';
import { splitFieldIssues } from '../../../lib/validation';

export interface RecordVendorPaymentFormProps {
  orgId: string;
  /** Created payment. The route decides where to go next. */
  onSuccess?: (paymentId: string) => void;
  onBack?: () => void;
  /** Prefill, e.g. when opened from a bill detail ("Record payment"). */
  initialVendorId?: string;
  initialBillId?: string;
}

interface DraftAllocation extends VendorPaymentAllocationDraft {
  key: string;
  billNumber: string;
  outstandingMinor: string;
}

let allocationKey = 0;
const nextAllocationKey = () => `alloc-${++allocationKey}`;

export function RecordVendorPaymentForm({
  orgId,
  onSuccess,
  onBack,
  initialVendorId,
  initialBillId,
}: RecordVendorPaymentFormProps) {
  const { t } = useTranslation('vendor-payment');
  const { t: tv } = useTranslation('vendor-bill');
  const { t: tc } = useTranslation('common');
  const { locale } = useLocale();

  const [vendorId, setVendorId] = useState<string | null>(initialVendorId ?? null);
  const [draftBillId, setDraftBillId] = useState<string | null>(initialBillId ?? null);
  const [draftAmount, setDraftAmount] = useState('');
  const [method, setMethod] = useState<VendorPaymentMethod>('bank');
  const [paymentDate, setPaymentDate] = useState(todayLocal());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [allocations, setAllocations] = useState<DraftAllocation[]>([]);
  /** Per-field validation errors, keyed by form field (`vendorId`, `allocations.0`). */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  /** Errors on the not-yet-added draft allocation. */
  const [draftErrors, setDraftErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Warn before discarding the draft on back (hardware or header).
  // `paymentDate` defaults to today and `method` to bank; the
  // half-filled draft allocation counts as dirty too.
  const [initialDate] = useState(todayLocal);
  const isDirty =
    vendorId !== (initialVendorId ?? null) ||
    draftBillId !== (initialBillId ?? null) ||
    draftAmount !== '' ||
    method !== 'bank' ||
    paymentDate !== initialDate ||
    reference !== '' ||
    notes !== '' ||
    allocations.length > 0;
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
  // Prefill source: vendor options load the first 50 only, so a
  // prefilled vendor beyond that page would show the placeholder
  // while the value is already set. The single-vendor fetch gives
  // the display name for a synthetic option below.
  const prefilledVendor = useVendor(orgId, initialVendorId ?? '', {
    enabled: Boolean(initialVendorId),
  });
  const billsQuery = useVendorBills(
    orgId,
    { partyId: vendorId ?? undefined },
    { enabled: Boolean(vendorId) },
  );
  const createMutation = useCreateVendorPayment(orgId);

  const vendorOptions: SelectorOption[] = useMemo(
    () =>
      [
        ...(initialVendorId && prefilledVendor.data
          ? [
              {
                value: initialVendorId,
                label: prefilledVendor.data.displayName,
              },
            ]
          : []),
        ...(vendorsQuery.data ?? []).map((option) => ({
          value: option.id,
          label: option.name,
        })),
      ].filter(
        (option, index, all) =>
          all.findIndex((o) => o.value === option.value) === index,
      ),
    [vendorsQuery.data, initialVendorId, prefilledVendor.data],
  );

  const payableBills = useMemo(
    () => (billsQuery.data?.items ?? []).filter(isPayableBill),
    [billsQuery.data],
  );

  /** One currency per payment, from the first allocation. */
  const paymentCurrency = allocations[0]?.currency ?? null;

  const billOptions: SelectorOption[] = useMemo(
    () =>
      payableBills
        .filter(
          (bill) =>
            (paymentCurrency === null || bill.currency === paymentCurrency) &&
            !allocations.some((a) => a.billId === bill.id),
        )
        .map((bill) => ({
          value: bill.id,
          label: `${bill.number} · ${formatMinorAmount(bill.outstandingAmount, bill.currency, locale)}`,
        })),
    [payableBills, paymentCurrency, allocations, locale],
  );

  const methodOptions: SelectorOption[] = (
    ['cash', 'bank'] as const
  ).map((value) => ({ value, label: t(`labels.method.${value}`) }));

  const required = tc('validation.required');
  // The vendor-bill namespace carries the pay dialog copy (the
  // vendor-payment namespace has no `ui` section in contracts).
  const amountInvalid = tv('ui.payDialog.amountInvalid');

  const addAllocation = () => {
    const errors: Record<string, string> = {};
    const bill = payableBills.find((b) => b.id === draftBillId);
    if (!bill) {
      errors.draftBillId = required;
    }
    const amount = draftAmount.trim() === ''
      ? minorToMajor(bill?.outstandingAmount ?? '0', bill?.currency ?? 'USD')
      : draftAmount.trim();
    if (!bill) {
      setDraftErrors(errors);
      return;
    }
    if (!isValidMajorAmount(amount, bill.currency)) {
      errors.draftAmount = amountInvalid;
    } else {
      const amountMinor = majorToMinor(amount, bill.currency);
      if (
        amountMinor === null ||
        BigInt(amountMinor) <= 0n ||
        BigInt(amountMinor) > BigInt(bill.outstandingAmount)
      ) {
        errors.draftAmount = amountInvalid;
      }
    }
    if (Object.keys(errors).length > 0) {
      setDraftErrors(errors);
      return;
    }
    setDraftErrors({});
    setAllocations((current) => [
      ...current,
      {
        key: nextAllocationKey(),
        billId: bill.id,
        billNumber: bill.number,
        currency: bill.currency,
        outstandingMinor: bill.outstandingAmount,
        amountMajor: amount,
      },
    ]);
    setDraftBillId(null);
    setDraftAmount('');
  };

  const totalMinor = useMemo(() => {
    if (allocations.length === 0) return null;
    const currency = allocations[0].currency;
    const sum = allocations.reduce((acc, allocation) => {
      const minor = majorToMinor(allocation.amountMajor, allocation.currency);
      return minor === null ? acc : acc + BigInt(minor);
    }, 0n);
    return { currency, minor: sum.toString() };
  }, [allocations]);

  const submit = () => {
    const built = buildVendorPaymentInput(
      {
        vendorId,
        paymentDate,
        method,
        reference,
        notes,
        allocations,
      },
      majorToMinor,
    );
    if (!built.ok) {
      const split = splitFieldIssues(built.issues, (code) => {
        switch (code) {
          case 'required':
            return required;
          case 'no-allocations':
            return tv('ui.payments.none');
          case 'amount-invalid':
            return amountInvalid;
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
      onSuccess: (payment) => {
        showToast(t('vendor-payment:msgs.VENDOR_PAYMENT_CREATED'));
        onSuccess?.(payment.id);
      },
      onError: (error) =>
        setSubmitError(
          serverErrorMessage(error, t, 'vendor-payment') ??
            tc('alertMsgs.unknownError'),
        ),
    });
  };

  return (
    <Screen
      header={
        <AppHeader
          title={tv('ui.payDialog.open')}
          subtitle={tv('ui.payments.description')}
          onBack={onBack}
          backLabel={tv('ui.back')}
        />
      }
      footer={
        <Button
          label={tv('ui.payDialog.confirm')}
          loading={createMutation.isPending}
          disabled={!vendorId || allocations.length === 0 || createMutation.isPending}
          onPress={submit}
        />
      }
    >
      <View className="gap-4">
        <Card>
          <View className="gap-4">
            <View className="gap-1">
              <Selector
                label={tv('ui.supplier')}
                title={tv('ui.supplier')}
                placeholder={tc('placeholders.select')}
                options={vendorOptions}
                value={vendorId}
                onSelect={(value) => {
                  setVendorId(value);
                  setDraftBillId(null);
                  setAllocations([]);
                }}
              />
              {fieldErrors.vendorId ? (
                <Text className="text-xs text-destructive">{fieldErrors.vendorId}</Text>
              ) : null}
            </View>
            <TextInput
              label={tv('ui.payDialog.date')}
              value={paymentDate}
              onChangeText={setPaymentDate}
              placeholder="YYYY-MM-DD"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="numbers-and-punctuation"
              error={fieldErrors.paymentDate}
            />
            <View className="gap-1">
              <Selector
                label={tv('ui.payDialog.method')}
                title={tv('ui.payDialog.method')}
                placeholder={tc('placeholders.select')}
                options={methodOptions}
                value={method}
                onSelect={(value) => setMethod(value as VendorPaymentMethod)}
              />
              {fieldErrors.method ? (
                <Text className="text-xs text-destructive">{fieldErrors.method}</Text>
              ) : null}
            </View>
            <TextInput
              label={tv('ui.payDialog.reference')}
              value={reference}
              onChangeText={setReference}
              autoCapitalize="none"
              autoCorrect={false}
              error={fieldErrors.referenceNumber}
            />
            <TextInput
              label={tv('ui.notes')}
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
              {tv('ui.payments.bills')}
            </Text>
            {allocations.map((allocation, index) => (
              <View key={allocation.key} className="gap-1">
                <View className="flex-row items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
                  <View className="min-w-0 flex-1">
                    <Text numberOfLines={1} className="text-base font-medium text-foreground">
                      {allocation.billNumber}
                    </Text>
                    <Text numberOfLines={1} className="text-sm text-muted-foreground">
                      {`${allocation.amountMajor} ${allocation.currency}`}
                    </Text>
                  </View>
                  <Button
                    label={tc('actions.delete')}
                    variant="ghost"
                    size="sm"
                    onPress={() =>
                      setAllocations((current) =>
                        current.filter((a) => a.key !== allocation.key),
                      )
                    }
                  />
                </View>
                {fieldErrors[`allocations.${index}`] ? (
                  <Text className="text-xs text-destructive">{fieldErrors[`allocations.${index}`]}</Text>
                ) : null}
              </View>
            ))}
            <View className="gap-1">
              <Selector
                label={tv('ui.number')}
                title={tv('ui.number')}
                placeholder={tc('placeholders.select')}
                options={billOptions}
                value={draftBillId}
                disabled={!vendorId}
                onSelect={(value) => {
                  setDraftBillId(value);
                  setDraftAmount('');
                }}
              />
              {draftErrors.draftBillId ? (
                <Text className="text-xs text-destructive">{draftErrors.draftBillId}</Text>
              ) : null}
            </View>
            <TextInput
              label={tv('ui.payDialog.amount')}
              value={draftAmount}
              onChangeText={setDraftAmount}
              placeholder={
                draftBillId
                  ? minorToMajor(
                      payableBills.find((b) => b.id === draftBillId)
                        ?.outstandingAmount ?? '0',
                      payableBills.find((b) => b.id === draftBillId)
                        ?.currency ?? 'USD',
                    )
                  : undefined
              }
              keyboardType="decimal-pad"
              autoCapitalize="none"
              autoCorrect={false}
              error={draftErrors.draftAmount}
            />
            <Button
              label={tc('actions.add')}
              variant="secondary"
              disabled={!draftBillId}
              onPress={addAllocation}
            />
            {totalMinor ? (
              <Text className="text-base font-semibold text-foreground">
                {`${tv('ui.payments.amount')}: ${formatMinorAmount(totalMinor.minor, totalMinor.currency, locale)}`}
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
