/**
 * Pure account creation form. Owns only its ephemeral form state; it
 * never calls the API — on submit it hands a validated
 * `CreateAccountInput` to its container, which posts it online.
 * Validation is `CreateAccountSchema` from contracts (the same schema
 * the server validates with); the first issue message is shown.
 * Online-only: accounts are not a sync-writable entity.
 */
import { useMemo, useState } from 'react';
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
import type { AccountDto, AccountType, CreateAccountInput } from '../types';
import { buildAccountInput } from '../lib/account-draft';

// `SafeAreaView` comes from react-native-safe-area-context, not
// react-native: uniwind's Metro resolver only rewrites react-native core
// imports, so a `className` on a third-party component is dropped and the
// component renders with no style at all. A `flex-1` screen then collapses
// to zero height and paints nothing while the tab bar still draws. Wrap it
// so `className` reaches it.
const StyledSafeAreaView = withUniwind(SafeAreaView);

export interface AccountCreateCopy {
  title: string;
  description: string;
  codeLabel: string;
  nameLabel: string;
  descriptionLabel: string;
  typeLabel: string;
  parentLabel: string;
  parentNoneLabel: string;
  allowPostingLabel: string;
  yesLabel: string;
  noLabel: string;
  submitLabel: string;
  submittingLabel: string;
  cancelLabel: string;
  typeRequiredError: string;
  onlineOnlyNote: string;
  /** Dirty-back guard labels (common unsaved-changes copy). */
  unsavedTitle: string;
  unsavedMessage: string;
  unsavedDiscardLabel: string;
  unsavedCancelLabel: string;
}

export interface AccountCreateFormProps {
  copy: AccountCreateCopy;
  /** Full chart (one page) — the parent picker filters it by the chosen type. */
  accounts: AccountDto[];
  typeOptions: SelectorOption[];
  submitting: boolean;
  serverError: string | null;
  onSubmit: (input: CreateAccountInput) => void;
  onCancel: () => void;
}

export function AccountCreateForm({
  copy,
  accounts,
  typeOptions,
  submitting,
  serverError,
  onSubmit,
  onCancel,
}: AccountCreateFormProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<AccountType | null>(null);
  const [parentId, setParentId] = useState<string | null>(null);
  const [allowPosting, setAllowPosting] = useState(true);
  /** Per-field validation errors, keyed by form field (`code`, `type`). */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Warn before discarding the draft on back (hardware or header).
  // `allowPosting` defaults to true, so only a change away from it
  // counts as dirty.
  useDirtyBackGuard(
    code !== '' ||
      name !== '' ||
      description !== '' ||
      type !== null ||
      parentId !== null ||
      !allowPosting,
    {
      title: copy.unsavedTitle,
      message: copy.unsavedMessage,
      discardLabel: copy.unsavedDiscardLabel,
      cancelLabel: copy.unsavedCancelLabel,
    },
  );

  // A parent must have the same type, group children (never allow
  // direct posting) — the server enforces the rest (`ACCOUNT_PARENT_INVALID`).
  const parentOptions: SelectorOption[] = useMemo(
    () => [
      { value: '', label: copy.parentNoneLabel },
      ...accounts
        .filter((a) => a.type === type && !a.allowPosting)
        .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
        .map((a) => ({ value: a.id, label: `${a.code} ${a.name}` })),
    ],
    [accounts, type, copy.parentNoneLabel],
  );

  const handleSubmit = (): void => {
    const result = buildAccountInput({
      code,
      name,
      description,
      type,
      parentId,
      allowPosting,
    });
    if (!result.ok) {
      const split = splitFieldIssues(result.issues, (issueCode) =>
        issueCode === 'type-required' ? copy.typeRequiredError : null,
      );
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
            label={copy.codeLabel}
            value={code}
            onChangeText={setCode}
            autoCapitalize="none"
            autoCorrect={false}
            testID="account-code"
            error={fieldErrors.code}
          />
          <TextInput
            label={copy.nameLabel}
            value={name}
            onChangeText={setName}
            testID="account-name"
            error={fieldErrors.name}
          />
          <TextInput
            label={copy.descriptionLabel}
            value={description}
            onChangeText={setDescription}
            testID="account-description"
            error={fieldErrors.description}
          />
          <View className="gap-1">
            <Selector
              label={copy.typeLabel}
              title={copy.typeLabel}
              placeholder={copy.typeLabel}
              options={typeOptions}
              value={type}
              onSelect={(value) => {
                setType(value as AccountType);
                setParentId(null);
              }}
              testID="account-type"
            />
            {fieldErrors.type ? (
              <Text className="text-xs text-destructive">{fieldErrors.type}</Text>
            ) : null}
          </View>
          {type ? (
            <View className="gap-1">
              <Selector
                label={copy.parentLabel}
                title={copy.parentLabel}
                placeholder={copy.parentNoneLabel}
                options={parentOptions}
                value={parentId ?? ''}
                onSelect={(value) => setParentId(value === '' ? null : value)}
                testID="account-parent"
              />
              {fieldErrors.parentId ? (
                <Text className="text-xs text-destructive">{fieldErrors.parentId}</Text>
              ) : null}
            </View>
          ) : null}
          <View className="gap-1">
            <Selector
              label={copy.allowPostingLabel}
              title={copy.allowPostingLabel}
              placeholder={copy.allowPostingLabel}
              options={[
                { value: 'true', label: copy.yesLabel },
                { value: 'false', label: copy.noLabel },
              ]}
              value={allowPosting ? 'true' : 'false'}
              onSelect={(value) => setAllowPosting(value === 'true')}
              testID="account-allow-posting"
            />
            {fieldErrors.allowPosting ? (
              <Text className="text-xs text-destructive">{fieldErrors.allowPosting}</Text>
            ) : null}
          </View>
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
