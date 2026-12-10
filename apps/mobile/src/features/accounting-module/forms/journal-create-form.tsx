/**
 * Pure journal entry creation form. Owns only its ephemeral form state;
 * it never calls the API — on submit it hands a validated
 * `CreateJournalEntryInput` to its container, which posts it online.
 *
 * Money: amounts are typed as decimal major units and converted to
 * integer minor-unit strings with exact string math
 * (`parseMajorToMinor`); no floats anywhere. The entry is created as
 * DRAFT — posting is a separate, explicit action on the detail screen.
 * Online-only: journal entries are not a sync-writable entity, so this
 * form has no offline path; the container's copy says so.
 */
import { useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { withUniwind } from 'uniwind';
import {
  Button,
  Selector,
  TextInput,
  type SelectorOption,
} from '../../../design-system';
import { useDirtyBackGuard } from '../../../lib/navigation/use-dirty-back-guard';
import { splitFieldIssues } from '../../../lib/validation';
import type { CreateJournalEntryInput } from '../types';
import {
  buildJournalEntryInput,
  type JournalLineDraft,
} from '../lib/journal-draft';

// `SafeAreaView` comes from react-native-safe-area-context, not
// react-native: uniwind's Metro resolver only rewrites react-native core
// imports, so a `className` on a third-party component is dropped and the
// component renders with no style at all. A `flex-1` screen then collapses
// to zero height and paints nothing while the tab bar still draws. Wrap it
// so `className` reaches it.
const StyledSafeAreaView = withUniwind(SafeAreaView);

export interface JournalCreateCopy {
  title: string;
  description: string;
  dateLabel: string;
  descriptionLabel: string;
  accountLabel: string;
  debitLabel: string;
  creditLabel: string;
  linesTitle: string;
  addLineLabel: string;
  removeLineLabel: string;
  submitLabel: string;
  submittingLabel: string;
  cancelLabel: string;
  unbalancedError: string;
  invalidAmountError: string;
  selectAccountError: string;
  minLinesError: string;
  requiredError: string;
  onlineOnlyNote: string;
  /** Dirty-back guard labels (common unsaved-changes copy). */
  unsavedTitle: string;
  unsavedMessage: string;
  unsavedDiscardLabel: string;
  unsavedCancelLabel: string;
}

export interface JournalCreateFormProps {
  copy: JournalCreateCopy;
  accountOptions: SelectorOption[];
  /** Fraction digits of the organization's currency (from the trial balance). */
  fractionDigits: number;
  submitting: boolean;
  serverError: string | null;
  onSubmit: (input: CreateJournalEntryInput) => void;
  onCancel: () => void;
}

const todayIso = (): string => new Date().toISOString().slice(0, 10);

export function JournalCreateForm({
  copy,
  accountOptions,
  fractionDigits,
  submitting,
  serverError,
  onSubmit,
  onCancel,
}: JournalCreateFormProps) {
  const [date, setDate] = useState(todayIso());
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<JournalLineDraft[]>([
    { key: 'line-0', accountId: null, debit: '', credit: '' },
    { key: 'line-1', accountId: null, debit: '', credit: '' },
  ]);
  const [initialDate] = useState(todayIso);

  // Warn before discarding the draft on back (hardware or header).
  // The two empty lines are the default, not user input; `date`
  // defaults to today.
  useDirtyBackGuard(
    date !== initialDate ||
      description !== '' ||
      lines.length !== 2 ||
      lines.some(
        (line) =>
          line.accountId !== null || line.debit !== '' || line.credit !== '',
      ),
    {
      title: copy.unsavedTitle,
      message: copy.unsavedMessage,
      discardLabel: copy.unsavedDiscardLabel,
      cancelLabel: copy.unsavedCancelLabel,
    },
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const keyCounter = useRef(2);

  const updateLine = (
    key: string,
    patch: Partial<JournalLineDraft>,
  ): void => {
    setLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  };

  const handleSubmit = (): void => {
    const result = buildJournalEntryInput(
      { date, description, lines },
      fractionDigits,
    );
    if (!result.ok) {
      const split = splitFieldIssues(result.issues, (code) => {
        switch (code) {
          case 'required':
            return copy.requiredError;
          case 'min-lines':
            return copy.minLinesError;
          case 'select-account':
            return copy.selectAccountError;
          case 'invalid-amount':
            return copy.invalidAmountError;
          case 'unbalanced':
            return copy.unbalancedError;
          default:
            return null;
        }
      });
      setFieldErrors(split.fieldErrors);
      setFormError(split.formError);
      return;
    }
    setFieldErrors({});
    setFormError(null);
    onSubmit(result.data);
  };

  return (
    <StyledSafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-background">
      <View className="flex-1">
        <ScrollView
          className="flex-1 px-4"
          contentContainerClassName="gap-4 py-4"
          keyboardShouldPersistTaps="handled"
        >
          <Text className="text-lg font-semibold text-foreground">{copy.title}</Text>
          <Text className="text-sm text-muted-foreground">{copy.description}</Text>
          <Text className="text-sm text-muted-foreground">{copy.onlineOnlyNote}</Text>
          <TextInput
            label={copy.dateLabel}
            value={date}
            onChangeText={setDate}
            placeholder="YYYY-MM-DD"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="numbers-and-punctuation"
            testID="journal-date"
            error={fieldErrors.date}
          />
          <TextInput
            label={copy.descriptionLabel}
            value={description}
            onChangeText={setDescription}
            testID="journal-description"
            error={fieldErrors.description}
          />
          <Text className="text-base font-semibold text-foreground">
            {copy.linesTitle}
          </Text>
          {lines.map((line) => (
            <View key={line.key} className="gap-2 rounded-lg border border-border p-3">
              <View className="gap-1">
                <Selector
                  label={copy.accountLabel}
                  title={copy.accountLabel}
                  placeholder={copy.accountLabel}
                  options={accountOptions}
                  value={line.accountId}
                  onSelect={(value) => updateLine(line.key, { accountId: value })}
                  testID={`journal-line-account-${line.key}`}
                />
                {fieldErrors[`lines.${line.key}.accountId`] ? (
                  <Text className="text-xs text-destructive">{fieldErrors[`lines.${line.key}.accountId`]}</Text>
                ) : null}
              </View>
              <View className="flex-row gap-3">
                <View className="flex-1">
                  <TextInput
                    label={copy.debitLabel}
                    value={line.debit}
                    onChangeText={(text) => updateLine(line.key, { debit: text })}
                    keyboardType="decimal-pad"
                    testID={`journal-line-debit-${line.key}`}
                  />
                </View>
                <View className="flex-1">
                  <TextInput
                    label={copy.creditLabel}
                    value={line.credit}
                    onChangeText={(text) => updateLine(line.key, { credit: text })}
                    keyboardType="decimal-pad"
                    testID={`journal-line-credit-${line.key}`}
                  />
                </View>
              </View>
              {fieldErrors[`lines.${line.key}.amount`] ? (
                <Text className="text-xs text-destructive">{fieldErrors[`lines.${line.key}.amount`]}</Text>
              ) : null}
              {lines.length > 2 ? (
                <Button
                  label={copy.removeLineLabel}
                  variant="ghost"
                  size="sm"
                  onPress={() =>
                    setLines((prev) => prev.filter((l) => l.key !== line.key))
                  }
                />
              ) : null}
            </View>
          ))}
          <Button
            label={copy.addLineLabel}
            variant="secondary"
            onPress={() => {
              const key = `line-${keyCounter.current}`;
              keyCounter.current += 1;
              setLines((prev) => [
                ...prev,
                { key, accountId: null, debit: '', credit: '' },
              ]);
            }}
          />
          {formError ? (
            <Text className="text-sm text-destructive">{formError}</Text>
          ) : null}
          {serverError ? (
            <Text className="text-sm text-destructive">{serverError}</Text>
          ) : null}
        </ScrollView>
        <View className="border-t border-border bg-card px-4 py-3">
          <View className="flex-row gap-3">
            <Button
              label={submitting ? copy.submittingLabel : copy.submitLabel}
              loading={submitting}
              onPress={handleSubmit}
            />
            <Button
              label={copy.cancelLabel}
              variant="secondary"
              disabled={submitting}
              onPress={onCancel}
            />
          </View>
        </View>
      </View>
    </StyledSafeAreaView>
  );
}
