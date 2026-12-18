/**
 * Journal entries container. Only the container calls `useTranslation`,
 * API hooks, or `useLocale`; it builds already-translated `copy` and
 * already-formatted amounts and passes them to the pure
 * `JournalListView`. The feature never navigates: taps call
 * `onOpenEntry` / `onNewEntry` and the route decides.
 *
 * Data: `GET /accounting/organizations/{orgId}/journal-entries`
 * (server-side status filter and search, committed on submit; offset
 * pagination, contract default page size 20). Amounts are the server's
 * `totalDebit` in the entry currency.
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  JOURNAL_ENTRY_STATUSES,
  type JournalEntryStatus,
} from '@avuny/contracts/accounting';
import { useLocale } from '../../../i18n/use-locale';
import { useOrg } from '../../../providers/org-context';
import {
  EmptyState,
  ErrorState,
  Screen,
  SkeletonCard,
} from '../../../design-system';
import { formatAccountingMoney } from '../lib/money';
import { useJournalEntries } from '../accounting-api';
import {
  JournalListView,
  type JournalListCopy,
  type JournalListRow,
} from './journal-list-view';

export interface JournalListContainerProps {
  orgId?: string;
  onOpenEntry?: (entryId: string) => void;
  onNewEntry?: () => void;
}

export function JournalListContainer({
  orgId: orgIdProp,
  onOpenEntry,
  onNewEntry,
}: JournalListContainerProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const [searchText, setSearchText] = useState('');
  const [committedSearch, setCommittedSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<JournalEntryStatus | null>(null);
  const [page, setPage] = useState(1);

  const query = useJournalEntries(
    effectiveOrgId ?? '',
    {
      status: selectedStatus ?? undefined,
      search: committedSearch === '' ? undefined : committedSearch,
      page,
    },
    { enabled: effectiveOrgId !== null },
  );

  const copy: JournalListCopy = useMemo(
    () => ({
      // No `journalList.*` keys exist in contracts locales yet; the
      // fallbacks below are the English copy until they are added.
      title: t('accounting:journalList.title'),
      description: t(
        'accounting:journalList.description',
      ),
      searchPlaceholder: t(
        'accounting:journalList.search',
      ),
      newEntryLabel: t('accounting:journalList.newEntry'),
      allStatusesLabel: t('accounting:journalList.allStatuses'),
      statusLabels: {
        DRAFT: t('accounting:labels.journalStatuses.DRAFT'),
        POSTED: t('accounting:labels.journalStatuses.POSTED'),
        REVERSED: t('accounting:labels.journalStatuses.REVERSED'),
      },
      emptyTitle: t('accounting:journalList.emptyTitle'),
      emptyDescription: t(
        'accounting:journalList.emptyDescription',
      ),
      previousLabel: t('accounting:pagination.previous'),
      nextLabel: t('accounting:pagination.next'),
      pageLabel: t('accounting:pagination.pageOf', 'Page {page} of {pageCount}')
        .replace('{page}', String(query.data?.page ?? page))
        .replace(
          '{pageCount}',
          String(
            query.data
              ? Math.max(1, Math.ceil(query.data.total / query.data.pageSize))
              : 1,
          ),
        ),
    }),
    [t, query.data, page],
  );

  const statusOptions = useMemo(
    () => [
      { value: '', label: copy.allStatusesLabel },
      ...JOURNAL_ENTRY_STATUSES.map((status) => ({
        value: status,
        label: copy.statusLabels[status],
      })),
    ],
    [copy],
  );

  const rows: JournalListRow[] = useMemo(
    () =>
      (query.data?.items ?? []).map((entry) => ({
        entry,
        amount: formatAccountingMoney(entry.totalDebit, entry.currency, locale),
      })),
    [query.data, locale],
  );

  const pageCount = query.data
    ? Math.max(1, Math.ceil(query.data.total / query.data.pageSize))
    : 1;

  if (orgCtx.isLoading || query.isPending) {
    return (
      <Screen testID="journal-list-screen">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="journal-list-screen">
        {orgCtx.isError ? (
          <ErrorState
            message={t('common:alertMsgs.unknownError')}
            retryLabel={t('dashboard:ui.retry')}
            onRetry={() => orgCtx.refetch()}
          />
        ) : (
          <EmptyState title={copy.emptyTitle} description={copy.emptyDescription} />
        )}
      </Screen>
    );
  }
  if (query.isError || !query.data) {
    return (
      <Screen testID="journal-list-screen">
        <ErrorState
          message={t('common:alertMsgs.unknownError')}
          retryLabel={t('dashboard:ui.retry')}
          onRetry={() => void query.refetch()}
        />
      </Screen>
    );
  }

  return (
    <Screen testID="journal-list-screen">
      <JournalListView
        copy={copy}
        rows={rows}
        search={searchText}
        onSearchChange={setSearchText}
        onSearchSubmit={() => {
          setCommittedSearch(searchText.trim());
          setPage(1);
        }}
        statusOptions={statusOptions}
        selectedStatus={selectedStatus}
        onSelectStatus={(status) => {
          setSelectedStatus(status);
          setPage(1);
        }}
        page={page}
        pageCount={pageCount}
        onPreviousPage={() => setPage((p) => Math.max(1, p - 1))}
        onNextPage={() => setPage((p) => Math.min(pageCount, p + 1))}
        onOpenEntry={(entryId) => onOpenEntry?.(entryId)}
        onNewEntry={onNewEntry}
      />
    </Screen>
  );
}
