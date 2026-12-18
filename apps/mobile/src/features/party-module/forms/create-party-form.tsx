/**
 * Create customer form. Container + pure view, dashboard-module
 * pattern. Validates with the contracts `CreatePartySchema` (via
 * `buildCreatePartyPayload`) and posts online via `useCreateParty`.
 * Party is NOT sync-writable, so there is no offline path: when the
 * network is down the mutation fails, the error is shown, and the
 * form keeps its values. Single contact entries only (one email, one
 * phone, one address); the web form's up-to-10 entries are deferred.
 */
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { PartyDto, PartyRole } from '@avuny/contracts/party';
import { useOrg } from '../../../providers/org-context';
import {
  AppHeader,
  TextInput,
  Button,
  Card,
  ErrorState,
  Screen,
  SectionHeader,
  Selector,
  SkeletonCard,
  showToast,
} from '../../../design-system';
import { serverErrorMessage } from '../../../lib/api-errors';
import { useDirtyBackGuard } from '../../../lib/navigation/use-dirty-back-guard';
import { useCreateParty } from '../party-api';
import {
  buildCreatePartyPayload,
  type PartyFormValues,
} from '../lib/party';

export interface CreatePartyFormProps {
  orgId?: string;
  /** Defaults to CUSTOMER. Pass VENDOR for the vendors form. */
  role?: PartyRole;
  onSuccess?: (party: PartyDto) => void;
  onCancel?: () => void;
}

export interface CreatePartyCopy {
  title: string;
  description: string;
  partyTypeLabel: string;
  personLabel: string;
  organizationLabel: string;
  salutationLabel: string;
  salutationPlaceholder: string;
  /** Already-translated salutation labels, keyed by code. */
  salutationLabels: Record<string, string>;
  displayNameLabel: string;
  displayNamePlaceholder: string;
  legalNameLabel: string;
  legalNamePlaceholder: string;
  taxNumberLabel: string;
  taxNumberPlaceholder: string;
  websiteLabel: string;
  websitePlaceholder: string;
  notesLabel: string;
  notesPlaceholder: string;
  emailLabel: string;
  emailPlaceholder: string;
  phoneLabel: string;
  phonePlaceholder: string;
  addressTitle: string;
  addressLine1Label: string;
  addressLine1Placeholder: string;
  cityLabel: string;
  cityPlaceholder: string;
  countryCodeLabel: string;
  countryCodePlaceholder: string;
  alsoAddLabel: string;
  submitLabel: string;
  submittingLabel: string;
  cancelLabel: string;
  requiredError: string;
  invalidEmailError: string;
  errorMessage: string;
  retryLabel: string;
}

const SALUTATIONS = ['MR', 'MS', 'MRS', 'DR', 'PROF', 'OTHER'] as const;

export function CreatePartyFormView({
  copy,
  values,
  errors,
  submitError,
  isSubmitting,
  onChange,
  onSubmit,
  onCancel,
}: {
  copy: CreatePartyCopy;
  values: PartyFormValues;
  errors: Partial<Record<string, string>>;
  submitError: string | null;
  isSubmitting: boolean;
  onChange: (patch: Partial<PartyFormValues>) => void;
  onSubmit: () => void;
  onCancel?: () => void;
}) {
  return (
    <Screen
      testID="create-party-screen"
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
            label={isSubmitting ? copy.submittingLabel : copy.submitLabel}
            loading={isSubmitting}
            onPress={onSubmit}
            testID="party-submit"
          />
          {onCancel ? (
            <Button
              label={copy.cancelLabel}
              variant="ghost"
              onPress={onCancel}
              testID="party-cancel"
            />
          ) : null}
        </View>
      }
    >
      <View className="gap-4">
        <Card>
          <View className="gap-3">
            <View className="gap-1">
              <Selector
                label={copy.partyTypeLabel}
                title={copy.partyTypeLabel}
                placeholder={copy.personLabel}
                options={[
                  { value: 'PERSON', label: copy.personLabel },
                  { value: 'ORGANIZATION', label: copy.organizationLabel },
                ]}
                value={values.partyType}
                onSelect={(value) =>
                  onChange({
                    partyType: value as PartyFormValues['partyType'],
                    salutation: '',
                  })
                }
                testID="party-type-selector"
              />
              {errors.partyType ? (
                <Text className="text-xs text-destructive">{errors.partyType}</Text>
              ) : null}
            </View>
            {values.partyType === 'PERSON' ? (
              <View className="gap-1">
                <Selector
                  label={copy.salutationLabel}
                  title={copy.salutationLabel}
                  placeholder={copy.salutationPlaceholder}
                  options={SALUTATIONS.map((s) => ({
                    value: s,
                    label: copy.salutationLabels[s] ?? s,
                  }))}
                  value={values.salutation || null}
                  onSelect={(value) => onChange({ salutation: value })}
                  testID="party-salutation-selector"
                />
                {errors.salutation ? (
                  <Text className="text-xs text-destructive">{errors.salutation}</Text>
                ) : null}
              </View>
            ) : null}
            <TextInput
              label={copy.displayNameLabel}
              value={values.displayName}
              onChangeText={(text) => onChange({ displayName: text })}
              placeholder={copy.displayNamePlaceholder}
              error={errors.displayName}
              autoCapitalize="words"
              testID="party-display-name"
            />
            <TextInput
              label={copy.legalNameLabel}
              value={values.legalName}
              onChangeText={(text) => onChange({ legalName: text })}
              placeholder={copy.legalNamePlaceholder}
              error={errors.legalName}
              testID="party-legal-name"
            />
            <TextInput
              label={copy.taxNumberLabel}
              value={values.taxNumber}
              onChangeText={(text) => onChange({ taxNumber: text })}
              placeholder={copy.taxNumberPlaceholder}
              error={errors.taxNumber}
              autoCapitalize="characters"
              testID="party-tax-number"
            />
            <TextInput
              label={copy.websiteLabel}
              value={values.website}
              onChangeText={(text) => onChange({ website: text })}
              placeholder={copy.websitePlaceholder}
              error={errors.website}
              autoCapitalize="none"
              keyboardType="url"
              testID="party-website"
            />
            <TextInput
              label={copy.notesLabel}
              value={values.notes}
              onChangeText={(text) => onChange({ notes: text })}
              placeholder={copy.notesPlaceholder}
              error={errors.notes}
              multiline
              testID="party-notes"
            />
          </View>
        </Card>

        <View className="gap-2">
          <SectionHeader title={copy.emailLabel} />
          <Card>
            <TextInput
              label={copy.emailLabel}
              value={values.email}
              onChangeText={(text) => onChange({ email: text })}
              placeholder={copy.emailPlaceholder}
              error={errors.email}
              autoCapitalize="none"
              keyboardType="email-address"
              testID="party-email"
            />
          </Card>
        </View>

        <View className="gap-2">
          <SectionHeader title={copy.phoneLabel} />
          <Card>
            <TextInput
              label={copy.phoneLabel}
              value={values.phone}
              onChangeText={(text) => onChange({ phone: text })}
              placeholder={copy.phonePlaceholder}
              error={errors.phone}
              keyboardType="phone-pad"
              testID="party-phone"
            />
          </Card>
        </View>

        <View className="gap-2">
          <SectionHeader title={copy.addressTitle} />
          <Card>
            <View className="gap-3">
              <TextInput
                label={copy.addressLine1Label}
                value={values.addressLine1}
                onChangeText={(text) => onChange({ addressLine1: text })}
                placeholder={copy.addressLine1Placeholder}
                error={errors.addressLine1}
                testID="party-address-line1"
              />
              <TextInput
                label={copy.cityLabel}
                value={values.city}
                onChangeText={(text) => onChange({ city: text })}
                placeholder={copy.cityPlaceholder}
                error={errors.city}
                testID="party-city"
              />
              <TextInput
                label={copy.countryCodeLabel}
                value={values.countryCode}
                onChangeText={(text) => onChange({ countryCode: text })}
                placeholder={copy.countryCodePlaceholder}
                error={errors.countryCode}
                autoCapitalize="characters"
                testID="party-country-code"
              />
            </View>
          </Card>
        </View>

        <Button
          label={`${values.alsoAddOppositeRole ? '✓ ' : ''}${copy.alsoAddLabel}`}
          variant="secondary"
          onPress={() =>
            onChange({
              alsoAddOppositeRole: !values.alsoAddOppositeRole,
            })
          }
          testID="party-also-add-toggle"
        />

        {submitError ? (
          <Text className="text-sm text-destructive">{submitError}</Text>
        ) : null}
      </View>
    </Screen>
  );
}

const EMPTY_VALUES: PartyFormValues = {
  role: 'CUSTOMER',
  alsoAddOppositeRole: false,
  partyType: 'ORGANIZATION',
  salutation: '',
  displayName: '',
  legalName: '',
  taxNumber: '',
  website: '',
  notes: '',
  email: '',
  phone: '',
  addressLine1: '',
  city: '',
  countryCode: '',
};

export function CreatePartyForm({
  orgId: orgIdProp,
  role = 'CUSTOMER',
  onSuccess,
  onCancel,
}: CreatePartyFormProps) {
  const { t } = useTranslation();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  // Empty defaults; `role` and `partyType` are defaults, not user input.
  const initialValues: PartyFormValues = { ...EMPTY_VALUES, role };
  const [values, setValues] = useState<PartyFormValues>(initialValues);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Warn before discarding the draft on back (hardware or header).
  const isDirty = (Object.keys(values) as (keyof PartyFormValues)[]).some(
    (key) => values[key] !== initialValues[key],
  );
  useDirtyBackGuard(isDirty, {
    title: t('common:unsavedChanges.title'),
    message: t(
      'common:unsavedChanges.message',
    ),
    discardLabel: t('common:actions.discard'),
    cancelLabel: t('common:actions.cancel', 'Cancel'),
  });

  const create = useCreateParty(effectiveOrgId ?? '');

  const copy: CreatePartyCopy = {
    title: t(`party:create.${role}.title`),
    description: t(`party:create.${role}.description`),
    partyTypeLabel: t('party:fields.partyType.label'),
    personLabel: t('party:labels.types.PERSON'),
    organizationLabel: t('party:labels.types.ORGANIZATION'),
    salutationLabel: t('party:fields.salutation.label'),
    salutationPlaceholder: t('party:fields.salutation.placeholder'),
    salutationLabels: {
      MR: t('party:labels.salutations.MR'),
      MS: t('party:labels.salutations.MS'),
      MRS: t('party:labels.salutations.MRS'),
      DR: t('party:labels.salutations.DR'),
      PROF: t('party:labels.salutations.PROF'),
      OTHER: t('party:labels.salutations.OTHER'),
    },
    displayNameLabel: t('party:fields.displayName.label'),
    displayNamePlaceholder: t('party:fields.displayName.placeholder'),
    legalNameLabel: t('party:fields.legalName.label'),
    legalNamePlaceholder: t('party:fields.legalName.placeholder'),
    taxNumberLabel: t('party:fields.taxNumber.label'),
    taxNumberPlaceholder: t('party:fields.taxNumber.placeholder'),
    websiteLabel: t('party:fields.website.label'),
    websitePlaceholder: t('party:fields.website.placeholder'),
    notesLabel: t('party:fields.notes.label'),
    notesPlaceholder: t('party:fields.notes.placeholder'),
    emailLabel: t('party:fields.email.label'),
    emailPlaceholder: t('party:fields.email.placeholder'),
    phoneLabel: t('party:fields.phone.label'),
    phonePlaceholder: t('party:fields.phone.placeholder'),
    addressTitle: t('party:contacts.addresses.title'),
    addressLine1Label: t('party:fields.addressLine1.label'),
    addressLine1Placeholder: t('party:fields.addressLine1.placeholder'),
    cityLabel: t('party:fields.city.label'),
    cityPlaceholder: t('party:fields.city.placeholder'),
    countryCodeLabel: t('party:fields.countryCode.label'),
    countryCodePlaceholder: t('party:fields.countryCode.placeholder'),
    alsoAddLabel: t(
      `party:create.alsoAdd.${role === 'CUSTOMER' ? 'VENDOR' : 'CUSTOMER'}`,
    ),
    submitLabel: t('party:create.submitLabel'),
    submittingLabel: t('party:create.submittingLabel'),
    cancelLabel: t('common:actions.cancel'),
    requiredError: t('common:validation.required'),
    invalidEmailError: t('common:validation.invalidEmail'),
    errorMessage: t('common:alertMsgs.unknownError'),
    retryLabel: t('dashboard:ui.retry'),
  };

  if (orgCtx.isLoading) {
    return (
      <Screen testID="create-party-screen">
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="create-party-screen">
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={() => orgCtx.refetch()}
        />
      </Screen>
    );
  }

  const handleChange = (patch: Partial<PartyFormValues>) => {
    setValues((prev) => ({ ...prev, ...patch }));
    setSubmitError(null);
  };

  const handleSubmit = () => {
    const built = buildCreatePartyPayload(values);
    if (!built.ok) {
      const fieldErrors: Partial<Record<string, string>> = {};
      let formError: string | null = null;
      for (const [field, message] of Object.entries(built.errors)) {
        const text =
          message === 'required'
            ? copy.requiredError
            : message === 'invalidEmail'
              ? copy.invalidEmailError
              : message;
        if (field === 'form') {
          formError = text;
        } else {
          fieldErrors[field] = text;
        }
      }
      setErrors(fieldErrors);
      setSubmitError(formError);
      return;
    }
    setErrors({});
    setSubmitError(null);
    create.mutate(built.data, {
      onSuccess: (party) => {
        showToast(
          t('common:msgs.create').replace(
            '{thing}',
            t(`party:labels.roles.${role}`),
          ),
        );
        onSuccess?.(party);
      },
      onError: (error) =>
        setSubmitError(
          serverErrorMessage(error, t, 'party') ?? copy.errorMessage,
        ),
    });
  };

  return (
    <CreatePartyFormView
      copy={copy}
      values={values}
      errors={errors}
      submitError={submitError}
      isSubmitting={create.isPending}
      onChange={handleChange}
      onSubmit={handleSubmit}
      onCancel={onCancel}
    />
  );
}
