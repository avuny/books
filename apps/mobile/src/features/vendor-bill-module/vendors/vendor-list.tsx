/**
 * Vendor list container. Only the container calls `useTranslation` and
 * API hooks; it builds already-translated `copy` and passes it to the
 * pure `VendorListView`. The feature never navigates: taps call
 * `onOpenVendor` and the route decides.
 *
 * Data: GET /party/organizations/{orgId}/parties?role=VENDOR — the
 * server list has a `search` parameter, so searching is server-side.
 * Read-only: vendor create/update belong to party-module (Sales agent).
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useVendors, vendorListSubtitle } from './vendor-api';
import {
  VendorListView,
  type VendorListCopy,
  type VendorListRow,
} from './vendor-list-view';

export interface VendorListProps {
  orgId: string;
  /** Vendor tap. The route decides the destination. */
  onOpenVendor?: (partyId: string) => void;
}

export function VendorList({ orgId, onOpenVendor }: VendorListProps) {
  const { t } = useTranslation('party');
  const { t: tc } = useTranslation('common');
  const [search, setSearch] = useState('');

  const query = useVendors(orgId, search);

  const copy: VendorListCopy = {
    title: t('list.VENDOR.title'),
    subtitle: t('list.VENDOR.description'),
    searchPlaceholder: t('list.search.placeholder'),
    emptyTitle: t('empty.VENDOR.title'),
    emptyDescription: t('empty.VENDOR.description'),
    errorMessage: tc('alertMsgs.unknownError'),
    retryLabel: tc('combobox.retry', 'Retry'),
  };

  const rows = useMemo<VendorListRow[]>(
    () =>
      (query.data?.items ?? []).map((vendor) => ({
        id: vendor.id,
        name: vendor.displayName,
        subtitle: vendorListSubtitle(vendor),
      })),
    [query.data],
  );

  return (
    <VendorListView
      copy={copy}
      rows={rows}
      search={search}
      onSearchChange={setSearch}
      loading={query.isLoading}
      error={query.isError}
      onRetry={() => void query.refetch()}
      onOpenVendor={(partyId) => onOpenVendor?.(partyId)}
    />
  );
}
