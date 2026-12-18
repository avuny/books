/**
 * Party details. Container + pure view, dashboard-module pattern.
 * Shows the party record as the server returns it: roles, type,
 * contacts (primary marked), timestamps. No activity feed: the
 * activity-log module has no HTTP routes (AUDIT.md gap 2), so there
 * is nothing real to show beyond created/updated.
 */
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { PartyDto } from '@avuny/contracts/party';
import { useLocale } from '../../../i18n/use-locale';
import { useOrg } from '../../../providers/org-context';
import {
  AppHeader,
  Button,
  Card,
  ErrorState,
  Screen,
  SectionHeader,
  SkeletonCard,
  StatusBadge,
} from '../../../design-system';
import { formatDateTime } from '../../../lib/money';
import { useParty } from '../party-api';
import { formatAddress } from '../lib/party';

export interface PartyDetailsProps {
  orgId?: string;
  partyId: string;
  onBack?: () => void;
  /** Record-payment tap. The route decides the destination (the
   * record screen, prefilled with this party). */
  onRecordPayment?: (partyId: string) => void;
}

export interface PartyDetailsCopy {
  listTitle: string;
  backLabel: string;
  typeLabel: string;
  legalNameLabel: string;
  taxNumberLabel: string;
  websiteLabel: string;
  notesLabel: string;
  emailsTitle: string;
  phonesTitle: string;
  addressesTitle: string;
  primaryLabel: string;
  createdAtLabel: string;
  updatedAtLabel: string;
  inactiveNotice: string;
  recordPaymentLabel: string;
  notFoundTitle: string;
  retryLabel: string;
  errorMessage: string;
}

export function PartyDetailsView({
  copy,
  party,
  typeLabel,
  roleLabels,
  createdAt,
  updatedAt,
  isLoading,
  isError,
  onBack,
  onRetry,
  onRecordPayment,
  canRecordPayment,
}: {
  copy: PartyDetailsCopy;
  party: PartyDto | null;
  /** Already-translated party-type label. */
  typeLabel: string;
  /** Already-translated role labels, keyed by role. */
  roleLabels: Record<string, string>;
  /** Already-formatted timestamps. */
  createdAt: string;
  updatedAt: string;
  isLoading: boolean;
  isError: boolean;
  onBack?: () => void;
  onRetry: () => void;
  onRecordPayment?: () => void;
  /**
   * True only when the party holds an active CUSTOMER role — the
   * record-payment flow allocates against customer invoices, so a
   * vendor-only party never sees the button here (vendors record
   * through the vendor-payment flow on their own details screen).
   */
  canRecordPayment: boolean;
}) {
  return (
    <Screen
      testID="party-details-screen"
      header={
        <AppHeader
          title={party?.displayName ?? copy.listTitle}
          onBack={onBack}
          backLabel={copy.backLabel}
        />
      }
    >
      {isLoading ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : isError || !party ? (
        <ErrorState
          message={isError ? copy.errorMessage : copy.notFoundTitle}
          retryLabel={copy.retryLabel}
          onRetry={onRetry}
        />
      ) : (
        <View className="gap-4">
          <Card>
            <View className="gap-2">
              <View className="flex-row flex-wrap gap-2">
                {party.roles.map((r) => (
                  <StatusBadge
                    key={r.role}
                    status={r.isActive ? 'active' : 'inactive'}
                    label={roleLabels[r.role] ?? r.role}
                  />
                ))}
                <StatusBadge status={party.partyType} label={typeLabel} />
              </View>
              {party.roles.some((r) => !r.isActive) ? (
                <Text className="text-sm text-warning">
                  {copy.inactiveNotice}
                </Text>
              ) : null}
            </View>
          </Card>

          <Card>
            <View className="gap-2">
              {(
                [
                  [copy.typeLabel, typeLabel],
                  [copy.legalNameLabel, party.legalName],
                  [copy.taxNumberLabel, party.taxNumber],
                  [copy.websiteLabel, party.website],
                  [copy.notesLabel, party.notes],
                ] as [string, string | null][]
              ).map(([label, value]) =>
                value ? (
                  <View key={label} className="flex-row justify-between gap-2">
                    <Text className="text-sm text-muted-foreground">{label}</Text>
                    <Text className="flex-1 text-end text-sm text-foreground">
                      {value}
                    </Text>
                  </View>
                ) : null,
              )}
            </View>
          </Card>

          {party.emails.length > 0 ? (
            <View className="gap-2">
              <SectionHeader title={copy.emailsTitle} />
              <Card>
                <View className="gap-2">
                  {party.emails.map((email) => (
                    <View
                      key={email.id}
                      className="flex-row items-center justify-between gap-2"
                    >
                      <Text className="flex-1 text-sm text-foreground">
                        {email.email}
                      </Text>
                      {email.isPrimary ? (
                        <Text className="text-xs text-muted-foreground">
                          {copy.primaryLabel}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              </Card>
            </View>
          ) : null}

          {party.phones.length > 0 ? (
            <View className="gap-2">
              <SectionHeader title={copy.phonesTitle} />
              <Card>
                <View className="gap-2">
                  {party.phones.map((phone) => (
                    <View
                      key={phone.id}
                      className="flex-row items-center justify-between gap-2"
                    >
                      <Text className="flex-1 text-sm text-foreground">
                        {phone.phone}
                      </Text>
                      {phone.isPrimary ? (
                        <Text className="text-xs text-muted-foreground">
                          {copy.primaryLabel}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              </Card>
            </View>
          ) : null}

          {party.addresses.length > 0 ? (
            <View className="gap-2">
              <SectionHeader title={copy.addressesTitle} />
              <Card>
                <View className="gap-2">
                  {party.addresses.map((address) => (
                    <View key={address.id} className="gap-1">
                      <Text className="text-sm text-foreground">
                        {formatAddress(address)}
                      </Text>
                      {address.isPrimary ? (
                        <Text className="text-xs text-muted-foreground">
                          {copy.primaryLabel}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              </Card>
            </View>
          ) : null}

          <Card>
            <View className="gap-2">
              <View className="flex-row justify-between gap-2">
                <Text className="text-sm text-muted-foreground">
                  {copy.createdAtLabel}
                </Text>
                <Text className="text-sm text-foreground">{createdAt}</Text>
              </View>
              <View className="flex-row justify-between gap-2">
                <Text className="text-sm text-muted-foreground">
                  {copy.updatedAtLabel}
                </Text>
                <Text className="text-sm text-foreground">{updatedAt}</Text>
              </View>
            </View>
          </Card>

          {canRecordPayment && onRecordPayment ? (
            <Button
              label={copy.recordPaymentLabel}
              variant="secondary"
              onPress={onRecordPayment}
              testID="party-record-payment"
            />
          ) : null}
        </View>
      )}
    </Screen>
  );
}

export function PartyDetails({
  orgId: orgIdProp,
  partyId,
  onBack,
  onRecordPayment,
}: PartyDetailsProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const query = useParty(effectiveOrgId ?? '', partyId, {
    enabled: effectiveOrgId !== null,
  });

  const copy: PartyDetailsCopy = {
    listTitle: t('party:list.CUSTOMER.title'),
    backLabel: t('party:details.back.CUSTOMER'),
    typeLabel: t('party:fields.partyType.label'),
    legalNameLabel: t('party:fields.legalName.label'),
    taxNumberLabel: t('party:fields.taxNumber.label'),
    websiteLabel: t('party:fields.website.label'),
    notesLabel: t('party:fields.notes.label'),
    emailsTitle: t('party:contacts.emails.title'),
    phonesTitle: t('party:contacts.phones.title'),
    addressesTitle: t('party:contacts.addresses.title'),
    primaryLabel: t('party:contacts.emails.primary'),
    createdAtLabel: t('party:details.createdAt'),
    updatedAtLabel: t('party:details.updatedAt'),
    inactiveNotice: t('party:details.inactiveNotice.CUSTOMER'),
    recordPaymentLabel: t('customer-payment:ui.dialog.open'),
    notFoundTitle: t('party:errors.PARTY_NOT_FOUND'),
    retryLabel: t('dashboard:ui.retry'),
    errorMessage: t('common:alertMsgs.unknownError'),
  };

  if (orgCtx.isLoading) {
    return (
      <Screen testID="party-details-screen">
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="party-details-screen">
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={() => orgCtx.refetch()}
        />
      </Screen>
    );
  }

  const party = query.data ?? null;
  return (
    <PartyDetailsView
      copy={copy}
      party={party}
      typeLabel={
        party ? t(`party:labels.types.${party.partyType}`) : ''
      }
      roleLabels={{
        CUSTOMER: t('party:labels.roles.CUSTOMER'),
        VENDOR: t('party:labels.roles.VENDOR'),
      }}
      createdAt={party ? formatDateTime(party.createdAt, locale) : ''}
      updatedAt={party ? formatDateTime(party.updatedAt, locale) : ''}
      isLoading={query.isPending}
      isError={query.isError}
      onBack={onBack}
      onRetry={() => void query.refetch()}
      onRecordPayment={
        onRecordPayment ? () => onRecordPayment(partyId) : undefined
      }
      canRecordPayment={
        party !== null &&
        party.roles.some((r) => r.role === 'CUSTOMER' && r.isActive)
      }
    />
  );
}
