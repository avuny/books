/**
 * Customers list. Container + pure view in one file, following the
 * dashboard-module pattern: only the container calls `useTranslation`,
 * API hooks or navigation; the view gets already-translated `copy`
 * and already-formatted values. The feature never navigates: row taps
 * and the create tap call callbacks and the route decides.
 *
 * Data: GET /organizations/{orgId}/parties (role filter, search,
 * active/inactive, offset pagination). `role` defaults to CUSTOMER;
 * the Purchases agent reuses this list with role VENDOR.
 */
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { PartyListItemDto, PartyRole } from '@avuny/contracts/party';
import { useLocale } from '../../../i18n/use-locale';
import { useOrg } from '../../../providers/org-context';
import {
  AppHeader,
  Button,
  EmptyState,
  ErrorState,
  FilterChips,
  ListRow,
  Screen,
  SearchBar,
  SkeletonCard,
} from '../../../design-system';
import { formatDate } from '../../../lib/money';
import { useParties } from '../party-api';
import { primaryEmail, primaryPhone } from '../lib/party';

const PAGE_SIZE = 20;

export interface PartyListProps {
  orgId?: string;
  /** Defaults to CUSTOMER. Pass VENDOR for the vendors list. */
  role?: PartyRole;
  onSelectParty?: (party: PartyListItemDto) => void;
  onCreate?: () => void;
}

export interface PartyListCopy {
  title: string;
  description: string;
  searchPlaceholder: string;
  activeLabel: string;
  inactiveLabel: string;
  createLabel: string;
  emptyTitle: string;
  emptyDescription: string;
  emptyInactiveTitle: string;
  emptyInactiveDescription: string;
  previousLabel: string;
  nextLabel: string;
  summary: string;
  retryLabel: string;
  errorMessage: string;
}

export interface PartyListRow {
  party: PartyListItemDto;
  title: string;
  subtitle: string | undefined;
}

export function PartyListView({
  copy,
  rows,
  isLoading,
  isError,
  isActive,
  onSelectActive,
  search,
  onSearchChange,
  onSubmitSearch,
  page,
  pageCount,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  refreshing,
  onRefresh,
  onSelectParty,
  onCreate,
  onRetry,
}: {
  copy: PartyListCopy;
  rows: PartyListRow[];
  isLoading: boolean;
  isError: boolean;
  isActive: boolean;
  onSelectActive: (active: boolean) => void;
  search: string;
  onSearchChange: (text: string) => void;
  onSubmitSearch: () => void;
  page: number;
  pageCount: number;
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  refreshing: boolean;
  onRefresh: () => void;
  onSelectParty?: (party: PartyListItemDto) => void;
  onCreate?: () => void;
  onRetry: () => void;
}) {
  return (
    <Screen
      testID="party-list-screen"
      scrollable={false}
      header={<AppHeader title={copy.title} subtitle={copy.description} />}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <View className="gap-3 pb-6">
        <SearchBar
          value={search}
          onChangeText={onSearchChange}
          placeholder={copy.searchPlaceholder}
          onSubmitEditing={onSubmitSearch}
          testID="party-search"
        />
        <FilterChips
          options={[
            { value: 'active', label: copy.activeLabel },
            { value: 'inactive', label: copy.inactiveLabel },
          ]}
          selectedValue={isActive ? 'active' : 'inactive'}
          onSelect={(value) => onSelectActive(value !== 'inactive')}
          testID="party-active-filter"
        />
        {onCreate ? (
          <Button label={copy.createLabel} onPress={onCreate} testID="party-create-button" />
        ) : null}
        {isLoading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : isError ? (
          <ErrorState
            message={copy.errorMessage}
            retryLabel={copy.retryLabel}
            onRetry={onRetry}
          />
        ) : rows.length === 0 ? (
          <EmptyState
            title={isActive ? copy.emptyTitle : copy.emptyInactiveTitle}
            description={
              isActive ? copy.emptyDescription : copy.emptyInactiveDescription
            }
            actionLabel={onCreate ? copy.createLabel : undefined}
            onActionPress={onCreate}
          />
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(row) => row.party.id}
            scrollEnabled={false}
            renderItem={({ item: row }) => (
              <ListRow
                title={row.title}
                subtitle={row.subtitle}
                onPress={
                  onSelectParty ? () => onSelectParty(row.party) : undefined
                }
                testID={`party-row-${row.party.id}`}
              />
            )}
          />
        )}
        {!isLoading && !isError && rows.length > 0 ? (
          <View className="flex-row items-center justify-between gap-2 pt-2">
            <Button
              label={copy.previousLabel}
              variant="secondary"
              size="sm"
              disabled={!hasPrevious}
              onPress={onPrevious}
            />
            <Button
              label={copy.nextLabel}
              variant="secondary"
              size="sm"
              disabled={!hasNext}
              onPress={onNext}
            />
          </View>
        ) : null}
        {!isLoading && !isError && pageCount > 0 ? (
          <Text className="pt-1 text-center text-sm text-muted-foreground">
            {copy.summary}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

export function PartyList({
  orgId: orgIdProp,
  role = 'CUSTOMER',
  onSelectParty,
  onCreate,
}: PartyListProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [page, setPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);

  const query = useParties(
    effectiveOrgId ?? '',
    {
      role,
      page,
      pageSize: PAGE_SIZE,
      search: submittedSearch || undefined,
      isActive,
    },
    { enabled: effectiveOrgId !== null },
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.refetch]);

  const resetPage = useCallback(() => setPage(1), []);
  const handleSelectActive = useCallback(
    (active: boolean) => {
      setIsActive(active);
      resetPage();
    },
    [resetPage],
  );
  const handleSubmitSearch = useCallback(() => {
    setSubmittedSearch(search.trim());
    resetPage();
  }, [search, resetPage]);

  const copy: PartyListCopy = {
    title: t(`party:list.${role}.title`),
    description: t(`party:list.${role}.description`),
    searchPlaceholder: t('party:list.search.placeholder'),
    activeLabel: t('party:list.tabs.active'),
    inactiveLabel: t('party:list.tabs.inactive'),
    createLabel: t(`party:actions.create.${role}`),
    emptyTitle: t(`party:empty.${role}.title`),
    emptyDescription: t(`party:empty.${role}.description`),
    emptyInactiveTitle: t('party:empty.inactive.title'),
    emptyInactiveDescription: t('party:empty.inactive.description'),
    previousLabel: t('party:pagination.previous'),
    nextLabel: t('party:pagination.next'),
    summary: '',
    retryLabel: t('dashboard:ui.retry'),
    errorMessage: t('common:alertMsgs.unknownError'),
  };

  if (orgCtx.isLoading) {
    return (
      <Screen testID="party-list-screen">
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="party-list-screen">
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={() => orgCtx.refetch()}
        />
      </Screen>
    );
  }

  const total = query.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, page * PAGE_SIZE);
  copy.summary = t('party:pagination.summary')
    .replace('{from}', String(from))
    .replace('{to}', String(to))
    .replace('{total}', String(total));

  const rows: PartyListRow[] = (query.data?.items ?? []).map((party) => {
    const email = primaryEmail(party);
    const phone = primaryPhone(party);
    const contact = [email, phone].filter(Boolean).join(' · ');
    const subtitle =
      contact ||
      `${t('party:details.updatedAt')} ${formatDate(party.updatedAt, locale)}`;
    return { party, title: party.displayName, subtitle };
  });

  return (
    <PartyListView
      copy={copy}
      rows={rows}
      isLoading={query.isPending}
      isError={query.isError}
      isActive={isActive}
      onSelectActive={handleSelectActive}
      search={search}
      onSearchChange={setSearch}
      onSubmitSearch={handleSubmitSearch}
      page={page}
      pageCount={pageCount}
      hasPrevious={page > 1}
      hasNext={page < pageCount}
      onPrevious={() => setPage((p) => Math.max(1, p - 1))}
      onNext={() => setPage((p) => Math.min(pageCount, p + 1))}
      refreshing={refreshing}
      onRefresh={handleRefresh}
      onSelectParty={onSelectParty}
      onCreate={onCreate}
      onRetry={() => void query.refetch()}
    />
  );
}
