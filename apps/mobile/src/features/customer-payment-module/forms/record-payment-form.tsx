/**
 * Record payment form. Container + pure view, dashboard-module
 * pattern. The form mirrors the web record-payment dialog: pick a
 * customer, pick one of their POSTED invoices with an outstanding
 * balance, enter the amount (full or partial), method, date and
 * reference.
 *
 * Two submit paths:
 * - Online: create a DRAFT via the API, then post it. The server
 *   books the ledger; the phone never marks anything Paid itself.
 * - Offline (the create call never reaches the server — a transport
 *   error, not a server 4xx): enqueue a `customer_payment` capture
 *   in the outbox. The capture is pending only, expires 72h after
 *   capture, and is never Paid on the phone.
 *
 * A server error (4xx/5xx) never falls back to a capture: the
 * payment may already exist as a DRAFT online, and capturing it
 * again would double-pay. The error is shown and the form keeps its
 * values.
 *
 * Promotion limit (server behaviour, see TODO.md): a capture only
 * promotes against an invoice that itself went through sync
 * (`resolveServerId` reads the change_log). A capture against an
 * ordinary posted invoice fails promotion visibly with
 * SYNC_ENTITY_NOT_FOUND — the payment must then be recorded online.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../../i18n/use-locale';
import { useOrg } from '../../../providers/org-context';
import {
  AppHeader,
  TextInput,
  Button,
  Card,
  Dialog,
  ErrorState,
  Screen,
  SearchBar,
  Selector,
  SkeletonCard,
  showToast,
} from '../../../design-system';
import {
  currencyDigits,
  formatDate,
  formatMinorMoney,
  fromMinorUnits,
} from '../../../lib/money';
import { ApiError } from '../../../api/client';
import { serverErrorMessage } from '../../../lib/api-errors';
import { useDirtyBackGuard } from '../../../lib/navigation/use-dirty-back-guard';
import { splitFieldIssues } from '../../../lib/validation';
import { useParty, usePartyOptions } from '../../party-module/party-api';
import {
  useSalesInvoice,
  useSalesInvoices,
} from '../../sales-invoice-module/sales-invoice-api';
import {
  createCustomerPaymentOnline,
  postCustomerPaymentOnline,
} from '../customer-payment-api';
import {
  buildPaymentCapturePatch,
  buildRecordPaymentPayload,
  type CustomerPaymentMethod,
  type RecordPaymentFormValues,
} from '../lib/payment-capture';
import { useEnqueuePaymentCapture } from '../lib/payment-sync';

export type RecordPaymentOutcome =
  | { mode: 'posted'; number: string }
  | { mode: 'pending'; expiresAt: string };

export interface RecordPaymentFormProps {
  orgId?: string;
  /**
   * Prefill from a contextual action (invoice details, customer
   * details): the party and/or invoice the payment is for. The party
   * options are cursor-paginated (first page only), so a prefilled
   * party/invoice is prepended as a synthetic option from its own
   * fetch below — otherwise the selector would show the placeholder
   * while the value was already set. The invoice fetch also seeds
   * the outstanding amount and currency once it loads.
   */
  initialPartyId?: string;
  initialInvoiceId?: string;
  onSuccess?: (outcome: RecordPaymentOutcome) => void;
  onCancel?: () => void;
}

export interface RecordPaymentCopy {
  title: string;
  description: string;
  customerLabel: string;
  customerPlaceholder: string;
  invoiceLabel: string;
  invoicePlaceholder: string;
  /** Already-formatted outstanding line, or null when no invoice is picked. */
  outstandingText: string | null;
  amountLabel: string;
  fullLabel: string;
  methodLabel: string;
  cashLabel: string;
  bankLabel: string;
  dateLabel: string;
  referenceLabel: string;
  notesLabel: string;
  confirmLabel: string;
  savingLabel: string;
  cancelLabel: string;
  noInvoiceError: string;
  amountInvalidError: string;
  requiredError: string;
  /** Confirmation dialog shown before the payment is posted. */
  confirmTitle: string;
  confirmDescription: string;
  pendingLabel: string;
  errorMessage: string;
  retryLabel: string;
}

export interface PickerOption {
  value: string;
  label: string;
}

export interface InvoiceOption extends PickerOption {
  outstandingMinor: string;
  currency: string;
}

/** Device-local today as YYYY-MM-DD (the server validates the fiscal period on post/promotion). */
export function localToday(): string {
  const now = new Date();
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function RecordPaymentFormView({
  copy,
  values,
  customerOptions,
  invoiceOptions,
  customerSearch,
  fieldErrors,
  submitError,
  outcome,
  outcomeText,
  isSubmitting,
  confirmOpen,
  onChange,
  onSelectInvoice,
  onUseFullAmount,
  onCustomerSearchChange,
  onSubmit,
  onConfirm,
  onConfirmOpenChange,
  onCancel,
}: {
  copy: RecordPaymentCopy;
  values: RecordPaymentFormValues;
  customerOptions: PickerOption[];
  invoiceOptions: InvoiceOption[];
  customerSearch: string;
  /** Per-field validation errors, keyed by form field (`amount`, `salesInvoiceId`). */
  fieldErrors: Record<string, string>;
  submitError: string | null;
  outcome: RecordPaymentOutcome | null;
  /** Already-formatted pending-expiry line, or null. */
  outcomeText: string | null;
  isSubmitting: boolean;
  /** Confirmation dialog before the payment is posted. */
  confirmOpen: boolean;
  onChange: (patch: Partial<RecordPaymentFormValues>) => void;
  onSelectInvoice: (invoiceId: string) => void;
  onUseFullAmount: () => void;
  onCustomerSearchChange: (text: string) => void;
  onSubmit: () => void;
  /** Runs the validated submit (online create+post, or offline capture). */
  onConfirm: () => void;
  onConfirmOpenChange: (open: boolean) => void;
  onCancel?: () => void;
}) {
  return (
    <Screen
      testID="record-payment-screen"
      header={
        <AppHeader
          title={copy.title}
          subtitle={copy.description}
          onBack={onCancel}
          backLabel={copy.cancelLabel}
        />
      }
      footer={
        <View className="gap-2">
          <Button
            label={isSubmitting ? copy.savingLabel : copy.confirmLabel}
            loading={isSubmitting}
            onPress={onSubmit}
            testID="record-payment-submit"
          />
          {onCancel ? (
            <Button
              label={copy.cancelLabel}
              variant="ghost"
              onPress={onCancel}
              testID="record-payment-cancel"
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
              testID="record-payment-customer-search"
            />
            <View className="gap-1">
              <Selector
                label={copy.customerLabel}
                title={copy.customerLabel}
                placeholder={copy.customerPlaceholder}
                options={customerOptions}
                value={values.partyId || null}
                onSelect={(value) =>
                  onChange({
                    partyId: value,
                    salesInvoiceId: '',
                    outstandingMinor: '0',
                    currency: '',
                    amount: '',
                  })
                }
                searchable={false}
                testID="record-payment-customer-selector"
              />
              {fieldErrors.partyId ? (
                <Text className="text-xs text-destructive">{fieldErrors.partyId}</Text>
              ) : null}
            </View>
            <View className="gap-1">
              <Selector
                label={copy.invoiceLabel}
                title={copy.invoiceLabel}
                placeholder={copy.invoicePlaceholder}
                options={invoiceOptions}
                value={values.salesInvoiceId || null}
                onSelect={onSelectInvoice}
                disabled={!values.partyId}
                testID="record-payment-invoice-selector"
              />
              {fieldErrors.salesInvoiceId ? (
                <Text className="text-xs text-destructive">{fieldErrors.salesInvoiceId}</Text>
              ) : null}
            </View>
            {values.salesInvoiceId && copy.outstandingText ? (
              <Text className="text-sm text-muted-foreground">
                {copy.outstandingText}
              </Text>
            ) : null}
            <View className="flex-row gap-2">
              <Button
                label={copy.fullLabel}
                variant="secondary"
                size="sm"
                disabled={!values.salesInvoiceId}
                onPress={onUseFullAmount}
                testID="record-payment-full"
              />
            </View>
            <TextInput
              label={copy.amountLabel}
              value={values.amount}
              onChangeText={(text) => onChange({ amount: text })}
              keyboardType="decimal-pad"
              error={fieldErrors.amount}
              testID="record-payment-amount"
            />
            <View className="gap-1">
              <Selector
                label={copy.methodLabel}
                title={copy.methodLabel}
                placeholder={copy.methodLabel}
                options={[
                  { value: 'cash', label: copy.cashLabel },
                  { value: 'bank', label: copy.bankLabel },
                ]}
                value={values.method}
                onSelect={(value) =>
                  onChange({ method: value as CustomerPaymentMethod })
                }
                testID="record-payment-method-selector"
              />
              {fieldErrors.method ? (
                <Text className="text-xs text-destructive">{fieldErrors.method}</Text>
              ) : null}
            </View>
            <TextInput
              label={copy.dateLabel}
              value={values.paymentDate}
              onChangeText={(text) => onChange({ paymentDate: text })}
              placeholder="YYYY-MM-DD"
              autoCapitalize="none"
              keyboardType="numbers-and-punctuation"
              error={fieldErrors.paymentDate}
              testID="record-payment-date"
            />
            <TextInput
              label={copy.referenceLabel}
              value={values.referenceNumber}
              onChangeText={(text) => onChange({ referenceNumber: text })}
              error={fieldErrors.referenceNumber}
              testID="record-payment-reference"
            />
            <TextInput
              label={copy.notesLabel}
              value={values.notes}
              onChangeText={(text) => onChange({ notes: text })}
              error={fieldErrors.notes}
              multiline
              testID="record-payment-notes"
            />
          </View>
        </Card>

        {outcome?.mode === 'pending' && outcomeText ? (
          <Card>
            <Text className="text-sm text-warning">{outcomeText}</Text>
          </Card>
        ) : null}
        {submitError ? (
          <Text className="text-sm text-destructive">{submitError}</Text>
        ) : null}
        <Dialog
          visible={confirmOpen}
          title={copy.confirmTitle}
          description={copy.confirmDescription}
          confirmLabel={copy.confirmLabel}
          cancelLabel={copy.cancelLabel}
          onConfirm={onConfirm}
          onCancel={() => onConfirmOpenChange(false)}
          loading={isSubmitting}
        />
      </View>
    </Screen>
  );
}

export function RecordPaymentForm({
  orgId: orgIdProp,
  initialPartyId,
  initialInvoiceId,
  onSuccess,
  onCancel,
}: RecordPaymentFormProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const [values, setValues] = useState<RecordPaymentFormValues>({
    partyId: initialPartyId ?? '',
    salesInvoiceId: initialInvoiceId ?? '',
    outstandingMinor: '0',
    currency: '',
    paymentDate: localToday(),
    method: 'cash',
    amount: '',
    referenceNumber: '',
    notes: '',
  });
  const [customerSearch, setCustomerSearch] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<RecordPaymentOutcome | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Warn before discarding the draft on back (hardware or header).
  // `outstandingMinor` / `currency` are derived from the chosen
  // invoice, not user input, so they are excluded; `paymentDate`
  // defaults to today and `method` to cash.
  const [initialDate] = useState(localToday);
  const isDirty =
    values.partyId !== (initialPartyId ?? '') ||
    values.salesInvoiceId !== (initialInvoiceId ?? '') ||
    values.paymentDate !== initialDate ||
    values.method !== 'cash' ||
    values.amount !== '' ||
    values.referenceNumber !== '' ||
    values.notes !== '';
  useDirtyBackGuard(isDirty, {
    title: t('common:unsavedChanges.title'),
    message: t(
      'common:unsavedChanges.message',
    ),
    discardLabel: t('common:actions.discard'),
    cancelLabel: t('common:actions.cancel', 'Cancel'),
  });

  const customers = usePartyOptions(
    effectiveOrgId ?? '',
    'CUSTOMER',
    customerSearch || undefined,
    { enabled: effectiveOrgId !== null },
  );
  const invoices = useSalesInvoices(
    effectiveOrgId ?? '',
    'POSTED',
    values.partyId || undefined,
    { enabled: effectiveOrgId !== null && values.partyId !== '' },
  );
  const enqueueCapture = useEnqueuePaymentCapture(effectiveOrgId ?? '');

  // Prefill sources. The invoice fetch gives partyId + customer name +
  // outstanding + currency in one read; the party fetch covers the
  // party-only prefill (customer details), where no invoice is known.
  const prefilledInvoice = useSalesInvoice(
    effectiveOrgId ?? '',
    initialInvoiceId ?? '',
    {
      enabled: effectiveOrgId !== null && !!initialInvoiceId,
    },
  );
  const prefilledParty = useParty(
    effectiveOrgId ?? '',
    initialPartyId ?? '',
    {
      enabled:
        effectiveOrgId !== null && !!initialPartyId && !initialInvoiceId,
    },
  );

  // Seed the invoice's money once its fetch lands. Runs once per
  // prefilled invoice id; a zero-outstanding invoice clears the
  // prefill instead of submitting against a settled invoice (the
  // detail screen only offers the action while outstanding > 0, so
  // this is defensive — e.g. the invoice was paid in between).
  const prefillAppliedRef = useRef<string | null>(null);
  useEffect(() => {
    const invoice = prefilledInvoice.data;
    if (!invoice || !initialInvoiceId) return;
    if (prefillAppliedRef.current === initialInvoiceId) return;
    prefillAppliedRef.current = initialInvoiceId;
    if (BigInt(invoice.outstandingAmount) <= 0n) {
      setValues((prev) => ({ ...prev, salesInvoiceId: '' }));
      return;
    }
    const digits = currencyDigits(invoice.currency);
    setValues((prev) => ({
      ...prev,
      partyId: invoice.partyId,
      salesInvoiceId: invoice.id,
      outstandingMinor: invoice.outstandingAmount,
      currency: invoice.currency,
      amount: fromMinorUnits(invoice.outstandingAmount, digits),
    }));
  }, [prefilledInvoice.data, initialInvoiceId]);

  // Confirmation copy: the dialog names the amount, the invoice and
  // the method, so the one tap that books the ledger is never blind.
  const confirmInvoice =
    invoices.data?.items.find((i) => i.id === values.salesInvoiceId) ??
    prefilledInvoice.data ??
    null;
  const confirmMethodLabel =
    values.method === 'cash'
      ? t('customer-payment:labels.method.cash')
      : t('customer-payment:labels.method.bank');
  const confirmAmountText =
    values.amount && values.currency
      ? `${values.amount} ${values.currency}`
      : values.amount;

  const copy: RecordPaymentCopy = {
    title: t('customer-payment:ui.dialog.open'),
    description: t('customer-payment:ui.description'),
    customerLabel: t('customer-payment:ui.customer'),
    customerPlaceholder: t('party:list.search.placeholder'),
    invoiceLabel: t('sales-invoice:ui.title'),
    invoicePlaceholder: t('sales-invoice:ui.none'),
    outstandingText: values.salesInvoiceId
      ? `${t('sales-invoice:ui.outstanding')}: ${formatMinorMoney(values.outstandingMinor, values.currency, locale)}`
      : null,
    amountLabel: t('customer-payment:ui.dialog.amount'),
    fullLabel: t('customer-payment:ui.dialog.full'),
    methodLabel: t('customer-payment:ui.dialog.method'),
    cashLabel: t('customer-payment:labels.method.cash'),
    bankLabel: t('customer-payment:labels.method.bank'),
    dateLabel: t('customer-payment:ui.dialog.date'),
    referenceLabel: t('customer-payment:ui.dialog.reference'),
    notesLabel: t('sales-invoice:ui.notes'),
    confirmLabel: t('customer-payment:ui.dialog.confirm'),
    savingLabel: t('customer-payment:ui.posting'),
    cancelLabel: t('common:actions.cancel'),
    noInvoiceError: t('customer-payment:errors.CUSTOMER_PAYMENT_NO_ALLOCATIONS'),
    amountInvalidError: t('customer-payment:ui.dialog.amountInvalid'),
    requiredError: t('common:validation.required'),
    confirmTitle: t(
      'customer-payment:ui.dialog.confirmPostTitle',
    ),
    confirmDescription: t(
      'customer-payment:ui.dialog.confirmPostDescription',
    )
      .replace('{amount}', confirmAmountText)
      .replace('{invoice}', confirmInvoice?.number ?? '')
      .replace('{method}', confirmMethodLabel),
    pendingLabel: t('sync:status.pendingPayment'),
    errorMessage: t('common:alertMsgs.unknownError'),
    retryLabel: t('dashboard:ui.retry'),
  };

  if (orgCtx.isLoading) {
    return (
      <Screen testID="record-payment-screen">
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="record-payment-screen">
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={() => orgCtx.refetch()}
        />
      </Screen>
    );
  }

  const digits = values.currency ? currencyDigits(values.currency) : 2;

  const handleChange = (patch: Partial<RecordPaymentFormValues>) => {
    setValues((prev) => ({ ...prev, ...patch }));
    setFieldErrors({});
    setSubmitError(null);
  };

  const handleSelectInvoice = useCallback(
    (invoiceId: string) => {
      const invoice = invoices.data?.items.find((i) => i.id === invoiceId);
      if (!invoice) return;
      setValues((prev) => ({
        ...prev,
        salesInvoiceId: invoiceId,
        outstandingMinor: invoice.outstandingAmount,
        currency: invoice.currency,
        amount: fromMinorUnits(invoice.outstandingAmount, currencyDigits(invoice.currency)),
      }));
      setFieldErrors({});
      setSubmitError(null);
    },
    [invoices.data],
  );

  const handleUseFullAmount = useCallback(() => {
    if (!values.salesInvoiceId) return;
    setValues((prev) => ({
      ...prev,
      amount: fromMinorUnits(prev.outstandingMinor, digits),
    }));
  }, [values.salesInvoiceId, values.outstandingMinor, digits]);

  /** Validate, then ask for confirmation — posting books the ledger. */
  const handleSubmit = useCallback(() => {
    const built = buildRecordPaymentPayload(values, digits);
    if (!built.ok) {
      const split = splitFieldIssues(built.issues, (code) => {
        switch (code) {
          case 'no-invoice':
            return copy.noInvoiceError;
          case 'amount-invalid':
          case 'invalid-money':
            return copy.amountInvalidError;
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
    setConfirmOpen(true);
  }, [values, digits, copy]);

  const handleConfirmSubmit = useCallback(async () => {
    const built = buildRecordPaymentPayload(values, digits);
    if (!built.ok) {
      setConfirmOpen(false);
      const split = splitFieldIssues(built.issues, (code) => {
        switch (code) {
          case 'no-invoice':
            return copy.noInvoiceError;
          case 'amount-invalid':
          case 'invalid-money':
            return copy.amountInvalidError;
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
    setConfirmOpen(false);
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      // Online first: create the DRAFT, then post it. The server
      // books the ledger; the phone never marks anything Paid.
      const created = await createCustomerPaymentOnline(
        effectiveOrgId,
        built.data,
      );
      const posted = await postCustomerPaymentOnline(
        effectiveOrgId,
        created.id,
      );
      const result: RecordPaymentOutcome = {
        mode: 'posted',
        number: posted.number,
      };
      setOutcome(result);
      showToast(t('customer-payment:msgs.CUSTOMER_PAYMENT_CREATED'));
      onSuccess?.(result);
    } catch (error) {
      if (error instanceof ApiError) {
        // The server answered (4xx/5xx): the payment may already
        // exist as a DRAFT online. Never fall back to a capture —
        // that would double-pay. Show the server's reason instead.
        setSubmitError(
          serverErrorMessage(error, t, 'customer-payment') ??
            copy.errorMessage,
        );
      } else {
        // Transport failure: the create never reached the server,
        // so capturing offline cannot double-pay. Pending only,
        // 72h expiry, never Paid.
        const capturedAt = new Date();
        const patch = buildPaymentCapturePatch(values, digits, capturedAt);
        if (!patch.ok) {
          setSubmitError(copy.errorMessage);
        } else {
          try {
            const { expiresAt } = await enqueueCapture.mutateAsync({
              patch: patch.data,
              capturedAt,
            });
            const result: RecordPaymentOutcome = {
              mode: 'pending',
              expiresAt,
            };
            setOutcome(result);
            showToast(copy.pendingLabel);
            onSuccess?.(result);
          } catch {
            setSubmitError(copy.errorMessage);
          }
        }
      }
    } finally {
      setIsSubmitting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, digits, effectiveOrgId]);

  // The prefilled party/invoice may sit beyond the first page of the
  // paginated pickers, so prepend them as synthetic options from their
  // own fetches — otherwise the selector shows the placeholder while
  // the value is already set. `customerName` is nullable on the
  // invoice snapshot; without a name there is no honest label, so the
  // customer option is skipped then (the invoice list still loads
  // from the set partyId).
  const prefilledCustomerId =
    initialPartyId ?? prefilledInvoice.data?.partyId ?? null;
  const prefilledCustomerLabel =
    prefilledParty.data?.displayName ??
    prefilledInvoice.data?.customerName ??
    null;
  const customerOptions: PickerOption[] = [
    ...(prefilledCustomerId && prefilledCustomerLabel
      ? [{ value: prefilledCustomerId, label: prefilledCustomerLabel }]
      : []),
    ...(customers.data?.items ?? []).map((o) => ({
      value: o.id,
      label: o.name,
    })),
  ].filter(
    (option, index, all) =>
      all.findIndex((o) => o.value === option.value) === index,
  );

  const invoiceOptions: InvoiceOption[] = [
    ...(prefilledInvoice.data &&
    BigInt(prefilledInvoice.data.outstandingAmount) > 0n
      ? [
          {
            value: prefilledInvoice.data.id,
            label: `${prefilledInvoice.data.number} · ${formatMinorMoney(prefilledInvoice.data.outstandingAmount, prefilledInvoice.data.currency, locale)}`,
            outstandingMinor: prefilledInvoice.data.outstandingAmount,
            currency: prefilledInvoice.data.currency,
          },
        ]
      : []),
    ...(invoices.data?.items ?? [])
      .filter((invoice) => BigInt(invoice.outstandingAmount) > 0n)
      .map((invoice) => ({
        value: invoice.id,
        label: `${invoice.number} · ${formatMinorMoney(invoice.outstandingAmount, invoice.currency, locale)}`,
        outstandingMinor: invoice.outstandingAmount,
        currency: invoice.currency,
      })),
  ].filter(
    (option, index, all) =>
      all.findIndex((o) => o.value === option.value) === index,
  );

  return (
    <RecordPaymentFormView
      copy={copy}
      values={values}
      customerOptions={customerOptions}
      invoiceOptions={invoiceOptions}
      customerSearch={customerSearch}
      fieldErrors={fieldErrors}
      submitError={submitError}
      outcome={outcome}
      outcomeText={
        outcome?.mode === 'pending'
          ? `${copy.pendingLabel} · ${formatDate(outcome.expiresAt.slice(0, 10), locale)}`
          : null
      }
      isSubmitting={isSubmitting}
      confirmOpen={confirmOpen}
      onChange={handleChange}
      onSelectInvoice={handleSelectInvoice}
      onUseFullAmount={handleUseFullAmount}
      onCustomerSearchChange={setCustomerSearch}
      onSubmit={handleSubmit}
      onConfirm={handleConfirmSubmit}
      onConfirmOpenChange={setConfirmOpen}
      onCancel={onCancel}
    />
  );
}
