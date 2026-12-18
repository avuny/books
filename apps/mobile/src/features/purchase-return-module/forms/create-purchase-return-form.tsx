/**
 * Create purchase return against a posted receipt — container.
 *
 * Flow: the server's returnable endpoint says what can still be
 * returned per receipt line, split by billed/unbilled buckets (base
 * quantities). The form converts each bucket to the receipt line's unit
 * (exact scaled math, truncated — see lib/returnable.ts) and lets the
 * user type a quantity per line, choosing which bucket it comes from.
 * Goods are taken from the location they were received at; cost is never
 * typed — the stock engine decides it at post. The return is created
 * DRAFT; posting is a separate server action and is never done from the
 * phone.
 *
 * Only the container calls `useTranslation` and API hooks; it builds
 * already-translated labels and passes them to the design-system inputs.
 * The feature never navigates: success calls `onSuccess` and the route
 * decides. Online only: purchase returns are not sync-writable (see
 * purchase-return-api.ts) — the mutation posts via `apiClient`.
 */
import { useEffect, useMemo, useState } from 'react';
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
import { todayLocal } from '../../purchase-order-module/lib/format-money';
import { useDirtyBackGuard } from '../../../lib/navigation/use-dirty-back-guard';
import { usePurchaseReceipt } from '../../purchase-receipt-module/purchase-receipt-api';
import { divideQty, isPositiveQty } from '../lib/returnable';
import {
  buildPurchaseReturnInput,
  type PurchaseReturnLineDraft,
} from '../lib/purchase-return-draft';
import { serverErrorMessage } from '../../../lib/api-errors';
import { splitFieldIssues } from '../../../lib/validation';
import {
  useCreatePurchaseReturn,
  useReturnable,
} from '../purchase-return-api';
import type { PurchaseReturnAgainst } from '../types';

export interface CreatePurchaseReturnFormProps {
  orgId: string;
  receiptId: string;
  /** Receipt number for the header title. */
  receiptNumber?: string;
  /** Created return. The route decides where to go next. */
  onSuccess?: (returnId: string) => void;
  onBack?: () => void;
}

interface DraftLine extends PurchaseReturnLineDraft {
  itemName: string;
  unitSymbol: string;
  locationName: string;
}

export function CreatePurchaseReturnForm({
  orgId,
  receiptId,
  receiptNumber,
  onSuccess,
  onBack,
}: CreatePurchaseReturnFormProps) {
  const { t } = useTranslation('purchase-return');
  const { t: tc } = useTranslation('common');

  const [returnDate, setReturnDate] = useState(todayLocal());
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [drafts, setDrafts] = useState<DraftLine[]>([]);
  /** Per-field validation errors, keyed by form field (`returnDate`, `lines.<receiptLineId>`). */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const receiptQuery = usePurchaseReceipt(orgId, receiptId);
  const returnableQuery = useReturnable(orgId, receiptId);
  const createMutation = useCreatePurchaseReturn(orgId, receiptId);

  const initialDrafts = useMemo<DraftLine[]>(() => {
    const receipt = receiptQuery.data;
    const returnable = returnableQuery.data;
    if (!receipt || !returnable) return [];
    const rows: DraftLine[] = [];
    for (const line of returnable.lines) {
      const receiptLine = receipt.lines.find((l) => l.id === line.purchaseReceiptLineId);
      if (!receiptLine) continue;
      const unbilledCap = divideQty(line.unbilledReturnableBaseQty, line.baseUnitFactor);
      const billedCap = divideQty(line.billedReturnableBaseQty, line.baseUnitFactor);
      if (unbilledCap === null || billedCap === null) continue;
      if (!isPositiveQty(unbilledCap) && !isPositiveQty(billedCap)) continue;
      rows.push({
        receiptLineId: line.purchaseReceiptLineId,
        itemName: line.itemName ?? receiptLine.itemName ?? t('ui.item'),
        unitSymbol: receiptLine.unitSymbol ?? '',
        locationId: receiptLine.locationId,
        locationName: receiptLine.locationName ?? '',
        unbilledCap,
        billedCap,
        qty: '',
        against: 'UNBILLED',
      });
    }
    return rows;
  }, [receiptQuery.data, returnableQuery.data, t]);

  // Seed the editable drafts once both queries land; keep user edits
  // afterwards.
  const [seeded, setSeeded] = useState(false);
  useEffect(() => {
    if (!seeded && initialDrafts.length > 0) {
      setDrafts(initialDrafts);
      setSeeded(true);
    }
  }, [seeded, initialDrafts]);

  // Warn before discarding the draft on back (hardware or header).
  // `returnDate` defaults to today; the seeded drafts are the
  // baseline — only a change away from them counts as dirty.
  const [initialDate] = useState(todayLocal);
  const isDirty =
    returnDate !== initialDate ||
    reason !== '' ||
    notes !== '' ||
    JSON.stringify(drafts) !== JSON.stringify(initialDrafts);
  useDirtyBackGuard(isDirty, {
    title: tc('unsavedChanges.title', 'Unsaved changes'),
    message: tc(
      'unsavedChanges.message',
      'You have unsaved changes. Leaving now will discard them.',
    ),
    discardLabel: tc('actions.discard', 'Discard'),
    cancelLabel: tc('actions.cancel', 'Cancel'),
  });

  const againstOptions = (draft: DraftLine): SelectorOption[] => {
    const options: SelectorOption[] = [
      { value: 'UNBILLED', label: t('labels.against.UNBILLED') },
    ];
    if (isPositiveQty(draft.billedCap)) {
      options.push({ value: 'BILLED', label: t('labels.against.BILLED') });
    }
    return options;
  };

  const setDraft = (receiptLineId: string, patch: Partial<DraftLine>) => {
    setDrafts((current) =>
      current.map((draft) =>
        draft.receiptLineId === receiptLineId ? { ...draft, ...patch } : draft,
      ),
    );
  };

  const submit = () => {
    const built = buildPurchaseReturnInput({
      returnDate,
      reason,
      notes,
      lines: drafts,
    });
    if (!built.ok) {
      const split = splitFieldIssues(built.issues, (code) => {
        switch (code) {
          case 'required':
            return tc('validation.required');
          case 'reason-required':
            return t('ui.reasonRequired');
          case 'invalid-qty':
            return t('ui.invalidQty');
          case 'no-lines':
            return t('ui.nothingToReturn');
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
      onSuccess: (returnDoc) => {
        showToast(
          tc('msgs.create', 'The {thing} has been created successfully').replace(
            '{thing}',
            t('ui.number', 'Return'),
          ),
        );
        onSuccess?.(returnDoc.id);
      },
      onError: (error) =>
        setSubmitError(
          serverErrorMessage(error, t, 'purchase-return') ??
            tc('alertMsgs.unknownError'),
        ),
    });
  };

  const loading = receiptQuery.isLoading || returnableQuery.isLoading;
  const error = receiptQuery.isError || returnableQuery.isError;

  return (
    <Screen
      header={
        <AppHeader
          title={
            receiptNumber
              ? t('ui.title').replace('{number}', receiptNumber)
              : t('ui.new')
          }
          subtitle={t('ui.description')}
          onBack={onBack}
          backLabel={t('ui.back')}
        />
      }
      footer={
        <Button
          label={
            createMutation.isPending
              ? tc('placeholders.loading')
              : t('ui.saveDraft')
          }
          loading={createMutation.isPending}
          disabled={drafts.length === 0 || createMutation.isPending}
          onPress={submit}
        />
      }
    >
      {loading ? (
        <Text className="py-8 text-center text-sm text-muted-foreground">
          {tc('placeholders.loading')}
        </Text>
      ) : error ? (
        <Text accessibilityRole="alert" className="py-8 text-center text-sm text-destructive">
          {tc('alertMsgs.unknownError')}
        </Text>
      ) : (
        <View className="gap-4">
          <Card>
            <View className="gap-4">
              <TextInput
                label={t('ui.date')}
                value={returnDate}
                onChangeText={setReturnDate}
                placeholder="YYYY-MM-DD"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="numbers-and-punctuation"
                error={fieldErrors.returnDate}
              />
              <TextInput
                label={t('ui.reason')}
                value={reason}
                onChangeText={setReason}
                error={fieldErrors.reason}
              />
              <TextInput
                label={t('ui.notes')}
                value={notes}
                onChangeText={setNotes}
                multiline
                error={fieldErrors.notes}
              />
            </View>
          </Card>

          {drafts.length === 0 ? (
            <Text className="py-4 text-center text-sm text-muted-foreground">
              {t('ui.nothingToReturn')}
            </Text>
          ) : (
            drafts.map((draft) => (
              <Card key={draft.receiptLineId}>
                <View className="gap-3">
                  <Text className="text-base font-semibold text-foreground">
                    {draft.itemName}
                  </Text>
                  <Text className="text-sm text-muted-foreground">
                    {`${t('ui.notBilledLeft')}: ${draft.unbilledCap}${draft.unitSymbol ? ` ${draft.unitSymbol}` : ''} · ${t('ui.billedLeft')}: ${draft.billedCap}${draft.unitSymbol ? ` ${draft.unitSymbol}` : ''}`}
                  </Text>
                  {draft.locationName ? (
                    <Text className="text-sm text-muted-foreground">
                      {draft.locationName}
                    </Text>
                  ) : null}
                  <TextInput
                    label={t('ui.quantity')}
                    value={draft.qty}
                    onChangeText={(text) =>
                      setDraft(draft.receiptLineId, { qty: text })
                    }
                    keyboardType="decimal-pad"
                    autoCapitalize="none"
                    autoCorrect={false}
                    error={fieldErrors[`lines.${draft.receiptLineId}`]}
                  />
                  <Selector
                    label={t('ui.against')}
                    title={t('ui.against')}
                    placeholder={tc('placeholders.select')}
                    options={againstOptions(draft)}
                    value={draft.against}
                    onSelect={(value) =>
                      setDraft(draft.receiptLineId, {
                        against: value as PurchaseReturnAgainst,
                      })
                    }
                  />
                </View>
              </Card>
            ))
          )}

          <Text className="text-xs text-muted-foreground">{t('ui.costNote')}</Text>

          {submitError ? (
            <Text accessibilityRole="alert" className="text-sm text-destructive">
              {submitError}
            </Text>
          ) : null}
        </View>
      )}
    </Screen>
  );
}
