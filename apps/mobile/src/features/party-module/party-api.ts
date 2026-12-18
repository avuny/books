/**
 * Party API layer — the only file in this feature that knows the
 * hand-written API client (`src/api/client.ts`) and the raw HTTP
 * envelope. Mirrors apps/web/src/features/party-module/party-api.ts.
 *
 * Endpoints (verified against the server routes on this branch,
 * `apps/server/src/api/modules/party/hono-routes/`):
 * - GET /organizations/{orgId}/parties?role=&page=&pageSize=&search=&isActive=
 * - GET /organizations/{orgId}/parties/{partyId}
 * - POST /organizations/{orgId}/parties
 * - GET /organizations/{orgId}/party-options?role=&limit=&cursor=&search=
 *
 * The list is offset-paginated (`PartyOffsetListResponseSchema`).
 * `isActive` defaults to true server-side when omitted, so there is
 * no server "all" filter: the list shows Active or Inactive.
 *
 * Party is NOT sync-writable (`SYNC_WRITABLE_ENTITIES` in
 * packages/contracts/src/sync/constants.ts has no `party`), so create
 * posts online via `apiClient` and the offline limitation is
 * documented in TODO.md. It never goes through the sync outbox.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CreatePartySchema,
  PartyDtoSchema,
  PartyOffsetListResponseSchema,
  type CreatePartyInput,
  type PartyDto,
  type PartyOffsetListQuery,
  type PartyRole,
} from '@avuny/contracts/party';
import {
  OptionListResponseSchema,
  type OptionListResponse,
} from '@avuny/contracts/common';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';

/* ------------------------- envelope normalisers ------------------------- */

const PartyListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: PartyOffsetListResponseSchema,
});

const PartyEnvelopeSchema = z.object({
  success: z.literal(true),
  data: PartyDtoSchema,
});

const PartyOptionsEnvelopeSchema = z.object({
  success: z.literal(true),
  data: OptionListResponseSchema,
});

/** Reject a malformed list envelope rather than rendering a wrong list. */
export const normalizePartyList = (data: unknown) =>
  PartyListEnvelopeSchema.parse(data).data;

/** Reject a malformed party envelope rather than rendering a wrong record. */
export const normalizeParty = (data: unknown): PartyDto =>
  PartyEnvelopeSchema.parse(data).data;

/** Reject a malformed options envelope rather than rendering wrong picker rows. */
export const normalizePartyOptions = (data: unknown): OptionListResponse =>
  PartyOptionsEnvelopeSchema.parse(data).data;

/** Validate a create payload against the contract schema before sending it. */
export const parseCreateParty = (data: unknown) =>
  CreatePartySchema.safeParse(data);

/* ------------------------------ query keys ------------------------------ */

export const getPartiesQueryKey = (
  orgId: string,
  query: PartyOffsetListQuery,
) => ['parties', orgId, query] as const;

export const getPartyQueryKey = (orgId: string, partyId: string) =>
  ['parties', orgId, partyId] as const;

export const getPartyOptionsQueryKey = (orgId: string, role: PartyRole) =>
  ['party-options', orgId, role] as const;

/* --------------------------- query construction --------------------------- */

/**
 * Build the list query string. `isActive` is always sent explicitly:
 * omitting it would silently default to active-only server-side.
 * `search` is dropped when blank (the server treats an empty search
 * as absent; sending it would 422 on the max-length check only if
 * over-long, but a blank string is meaningless either way).
 */
export function buildPartyListQuery(query: PartyOffsetListQuery): string {
  const params = new URLSearchParams({
    role: query.role,
    page: String(query.page),
    pageSize: String(query.pageSize),
    isActive: String(query.isActive ?? true),
  });
  if (query.search) params.set('search', query.search);
  return params.toString();
}

export function buildPartyOptionsQuery(search?: string): string {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  return params.toString();
}

/* --------------------------------- hooks --------------------------------- */

export function useParties(
  orgId: string,
  query: PartyOffsetListQuery,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getPartiesQueryKey(orgId, query),
    queryFn: async () =>
      normalizePartyList(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/parties?${buildPartyListQuery(query)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: (failureCount, error) => {
      if (
        error instanceof ApiError &&
        (error.status === 403 || error.status === 404 || error.status === 422)
      ) {
        return false;
      }
      return failureCount < 2;
    },
  });
}

export function useParty(
  orgId: string,
  partyId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getPartyQueryKey(orgId, partyId),
    queryFn: async () =>
      normalizeParty(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/parties/${encodeURIComponent(partyId)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: (failureCount, error) => {
      if (
        error instanceof ApiError &&
        (error.status === 403 || error.status === 404 || error.status === 422)
      ) {
        return false;
      }
      return failureCount < 2;
    },
  });
}

/**
 * Picker options for a role (customers for the sales forms).
 * Cursor-paginated; the hook loads the first page only — the picker
 * is a search box over that page, and a follow-up can page it.
 */
export function usePartyOptions(
  orgId: string,
  role: PartyRole,
  search?: string,
  options?: { enabled?: boolean },
) {
  const query = buildPartyOptionsQuery(search);
  return useQuery({
    queryKey: [...getPartyOptionsQueryKey(orgId, role), { search: search ?? '' }],
    queryFn: async () =>
      normalizePartyOptions(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/party-options?role=${role}${query ? `&${query}` : ''}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
  });
}

/**
 * Create a party. Online only — party is not sync-writable, so there
 * is no offline path; the caller surfaces the transport error and
 * the form stays open with its values. Never enqueue this in the
 * sync outbox: the server would reject it with
 * SYNC_ENTITY_NOT_WRITABLE.
 */
export function useCreateParty(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreatePartyInput) => {
      const parsed = parseCreateParty(input);
      if (!parsed.success) {
        throw new Error(
          parsed.error.issues.map((i) => i.message).join('; '),
        );
      }
      return normalizeParty(
        await apiClient.post(
          `/organizations/${encodeURIComponent(orgId)}/parties`,
          parsed.data,
        ),
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['parties', orgId] });
      void queryClient.invalidateQueries({
        queryKey: ['party-options', orgId],
      });
    },
  });
}
