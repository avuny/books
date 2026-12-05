/**
 * Vendor (supplier party) API layer for the Purchases features.
 *
 * Vendors are parties with the VENDOR role — there is no separate
 * vendor module. The Sales agent owns
 * `apps/mobile/src/features/party-module/`; until it exists, the
 * Purchases features read the party API directly from here (see the
 * duplication note in this feature's TODO.md). Do NOT build party
 * create/update here: this file is read-only (options, list, get).
 *
 * Endpoints (verified against the server routes on this branch;
 * mount `/party` in `apps/server/src/api/routes.ts`, route paths in
 * `apps/server/src/api/modules/party/hono-routes/`):
 * - GET /party/organizations/{orgId}/party-options?role=VENDOR&search=
 *   (cursor list of {id, name} for pickers)
 * - GET /party/organizations/{orgId}/parties?role=VENDOR&page=&pageSize=&search=
 *   (offset list; `role` is required by PartyOffsetListQuerySchema,
 *   `isActive` defaults to true server-side)
 * - GET /party/organizations/{orgId}/parties/{partyId}
 */
import { useQuery } from '@tanstack/react-query';
import { OptionListResponseSchema, type OptionDto } from '@avuny/contracts/common';
import {
  PartyDtoSchema,
  PartyOffsetListResponseSchema,
  type PartyDto,
  type PartyListItemDto,
  type PartyOffsetListResponse,
} from '@avuny/contracts/party';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../../api/client';

/* ------------------------- envelope normalisers ------------------------- */

const PartyOptionsEnvelopeSchema = z.object({
  success: z.literal(true),
  data: OptionListResponseSchema,
});

const PartyListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: PartyOffsetListResponseSchema,
});

const PartyEnvelopeSchema = z.object({
  success: z.literal(true),
  data: PartyDtoSchema,
});

/** Reject a malformed options envelope rather than rendering wrong picker rows. */
export const normalizeVendorOptions = (data: unknown): OptionDto[] =>
  PartyOptionsEnvelopeSchema.parse(data).data.items;

/** Reject a malformed list envelope rather than rendering a wrong list. */
export const normalizeVendorList = (data: unknown): PartyOffsetListResponse =>
  PartyListEnvelopeSchema.parse(data).data;

/** Reject a malformed detail envelope rather than rendering a wrong vendor. */
export const normalizeVendor = (data: unknown): PartyDto =>
  PartyEnvelopeSchema.parse(data).data;

/** A 403/404/422 is a permission, unknown-record or validation answer, not a transient failure: do not retry it. Mirrors the dashboard-module retry rule. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (
    error instanceof ApiError &&
    (error.status === 403 || error.status === 404 || error.status === 422)
  ) {
    return false;
  }
  return failureCount < 2;
}

/* --------------------------------- queries --------------------------------- */

export const getVendorOptionsQueryKey = (orgId: string, search?: string) =>
  ['party-options', orgId, 'VENDOR', search ?? ''] as const;

export const getVendorListQueryKey = (
  orgId: string,
  search?: string,
  page?: number,
) => ['vendors', orgId, search ?? '', page ?? 1] as const;

export const getVendorQueryKey = (orgId: string, partyId: string) =>
  ['vendors', orgId, partyId] as const;

/** Vendor picker options (id + display name), optionally filtered by a contains search. */
export function useVendorOptions(
  orgId: string,
  search?: string,
  options?: { enabled?: boolean },
) {
  const query = new URLSearchParams({ role: 'VENDOR', limit: '50' });
  if (search?.trim()) query.set('search', search.trim());
  return useQuery({
    queryKey: getVendorOptionsQueryKey(orgId, search),
    queryFn: async () =>
      normalizeVendorOptions(
        await apiClient.get(
          `/party/organizations/${orgId}/party-options?${query.toString()}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function useVendors(
  orgId: string,
  search?: string,
  page = 1,
  options?: { enabled?: boolean },
) {
  const query = new URLSearchParams({
    role: 'VENDOR',
    page: String(page),
    pageSize: '20',
  });
  if (search?.trim()) query.set('search', search.trim());
  return useQuery({
    queryKey: getVendorListQueryKey(orgId, search, page),
    queryFn: async () =>
      normalizeVendorList(
        await apiClient.get(
          `/party/organizations/${orgId}/parties?${query.toString()}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function useVendor(
  orgId: string,
  partyId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getVendorQueryKey(orgId, partyId),
    queryFn: async () =>
      normalizeVendor(
        await apiClient.get(
          `/party/organizations/${orgId}/parties/${partyId}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

/** Primary contact line for a list row, from the fields the list DTO carries. */
export function vendorListSubtitle(vendor: PartyListItemDto): string | undefined {
  return vendor.primaryEmail ?? vendor.primaryPhone ?? undefined;
}
