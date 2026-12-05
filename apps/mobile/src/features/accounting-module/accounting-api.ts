/**
 * Accounting API layer — the only file in this feature that knows the
 * hand-written API client (`src/api/client.ts`) and the raw HTTP envelope.
 * Mirrors the dashboard module's `dashboard-api.ts` pattern.
 *
 * Endpoints (verified against the server routes on this branch — every
 * path, method, permission and response schema below comes from
 * `apps/server/src/api/modules/accounting/hono-routes/*.route.ts` and
 * `packages/contracts/src/accounting/schemas.ts`; nothing is invented):
 * - GET  /accounting/organizations/{orgId}/accounts?search=&type=&isActive=&postableOnly=&page=&pageSize=
 * - GET  /accounting/organizations/{orgId}/accounts/{accountId}
 * - POST /accounting/organizations/{orgId}/accounts                     (create:accounting)
 * - GET  /accounting/organizations/{orgId}/journal-entries?status=&search=&from=&to=&accountId=&page=&pageSize=
 * - GET  /accounting/organizations/{orgId}/journal-entries/{entryId}
 * - POST /accounting/organizations/{orgId}/journal-entries             (create:accounting)
 * - POST /accounting/organizations/{orgId}/journal-entries/{entryId}/post    (create:accounting)
 * - POST /accounting/organizations/{orgId}/journal-entries/{entryId}/reverse (update:accounting)
 * - GET  /accounting/organizations/{orgId}/reports/trial-balance?asOf=&includeZero=
 * - GET  /accounting/organizations/{orgId}/reports/profit-and-loss?from=&to=
 * - GET  /accounting/organizations/{orgId}/reports/balance-sheet?asOf=
 * - GET  /accounting/organizations/{orgId}/reports/general-ledger?accountId=&from=&to=&page=&pageSize=
 * (`/accounting` mount in `apps/server/src/api/routes.ts`.)
 *
 * The server sends the `{ success: true, data }` envelope
 * (`resultToResponse` in `packages/utils/src/response.ts`); the
 * normalisers below validate it and return the payload. A value that
 * does not parse is an error, never a plausible zero or empty list.
 *
 * Online-only: accounting entities are NOT in SYNC_WRITABLE_ENTITIES
 * (`packages/contracts/src/sync/constants.ts`), so journal/account
 * creation goes through `apiClient` here, never the sync outbox. A
 * journal entry is created as DRAFT and posted only by the separate
 * post call; money effects therefore happen only on the server.
 *
 * Not wired (no mobile screen, no invented endpoint): periods,
 * account mappings, opening balances — the routes exist server-side
 * and are listed in TODO.md as deferred.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AccountDtoSchema,
  AccountOffsetListResponseSchema,
  BalanceSheetResponseSchema,
  CreateAccountSchema,
  CreateJournalEntrySchema,
  GeneralLedgerResponseSchema,
  JournalEntryDtoSchema,
  JournalEntryOffsetListResponseSchema,
  ProfitAndLossResponseSchema,
  ReverseJournalEntrySchema,
  TrialBalanceResponseSchema,
  type AccountDto,
  type AccountOffsetListResponse,
  type AccountType,
  type BalanceSheetResponse,
  type CreateAccountInput,
  type CreateJournalEntryInput,
  type GeneralLedgerResponse,
  type JournalEntryDto,
  type JournalEntryOffsetListResponse,
  type JournalEntryStatus,
  type ProfitAndLossResponse,
  type ReverseJournalEntryInput,
  type TrialBalanceResponse,
} from '@avuny/contracts/accounting';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';

/* ------------------------- envelope normalisers ------------------------- */

const envelope = <T>(schema: z.ZodType<T>) =>
  z.object({ success: z.literal(true), data: schema });

export const normalizeAccounts = (data: unknown): AccountOffsetListResponse =>
  envelope(AccountOffsetListResponseSchema).parse(data).data;

export const normalizeAccount = (data: unknown): AccountDto =>
  envelope(AccountDtoSchema).parse(data).data;

export const normalizeJournalEntries = (
  data: unknown,
): JournalEntryOffsetListResponse =>
  envelope(JournalEntryOffsetListResponseSchema).parse(data).data;

export const normalizeJournalEntry = (data: unknown): JournalEntryDto =>
  envelope(JournalEntryDtoSchema).parse(data).data;

export const normalizeTrialBalance = (data: unknown): TrialBalanceResponse =>
  envelope(TrialBalanceResponseSchema).parse(data).data;

export const normalizeProfitAndLoss = (
  data: unknown,
): ProfitAndLossResponse =>
  envelope(ProfitAndLossResponseSchema).parse(data).data;

export const normalizeBalanceSheet = (data: unknown): BalanceSheetResponse =>
  envelope(BalanceSheetResponseSchema).parse(data).data;

export const normalizeGeneralLedger = (data: unknown): GeneralLedgerResponse =>
  envelope(GeneralLedgerResponseSchema).parse(data).data;

/* ------------------------------ query input ----------------------------- */

export interface AccountsQueryInput {
  search?: string;
  type?: AccountType;
  isActive?: boolean;
  postableOnly?: boolean;
  page?: number;
  /** Defaults to the contract default (50); pass 200 for the full chart. */
  pageSize?: number;
}

export interface JournalEntriesQueryInput {
  status?: JournalEntryStatus;
  search?: string;
  from?: string;
  to?: string;
  accountId?: string;
  page?: number;
  pageSize?: number;
}

export interface TrialBalanceQueryInput {
  asOf?: string;
  includeZero?: boolean;
}

export interface GeneralLedgerQueryInput {
  accountId: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export interface ProfitAndLossQueryInput {
  from: string;
  to: string;
}

export interface BalanceSheetQueryInput {
  asOf?: string;
}

export function buildAccountsQuery(params: AccountsQueryInput): string {
  const query = new URLSearchParams();
  if (params.search) query.set('search', params.search);
  if (params.type) query.set('type', params.type);
  if (params.isActive !== undefined)
    query.set('isActive', String(params.isActive));
  if (params.postableOnly !== undefined)
    query.set('postableOnly', String(params.postableOnly));
  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.pageSize !== undefined)
    query.set('pageSize', String(params.pageSize));
  return query.toString();
}

export function buildJournalEntriesQuery(
  params: JournalEntriesQueryInput,
): string {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.search) query.set('search', params.search);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.accountId) query.set('accountId', params.accountId);
  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.pageSize !== undefined)
    query.set('pageSize', String(params.pageSize));
  return query.toString();
}

export function buildTrialBalanceQuery(params: TrialBalanceQueryInput): string {
  const query = new URLSearchParams();
  if (params.asOf) query.set('asOf', params.asOf);
  if (params.includeZero !== undefined)
    query.set('includeZero', String(params.includeZero));
  return query.toString();
}

export function buildGeneralLedgerQuery(
  params: GeneralLedgerQueryInput,
): string {
  const query = new URLSearchParams({ accountId: params.accountId });
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.pageSize !== undefined)
    query.set('pageSize', String(params.pageSize));
  return query.toString();
}

export function buildProfitAndLossQuery(
  params: ProfitAndLossQueryInput,
): string {
  return new URLSearchParams({ from: params.from, to: params.to }).toString();
}

export function buildBalanceSheetQuery(
  params: BalanceSheetQueryInput,
): string {
  const query = new URLSearchParams();
  if (params.asOf) query.set('asOf', params.asOf);
  return query.toString();
}

/* --------------------------------- queries -------------------------------- */

export const getAccountsQueryKey = (
  orgId: string,
  params: AccountsQueryInput,
) => ['accounting', orgId, 'accounts', params] as const;

export const getAccountQueryKey = (orgId: string, accountId: string) =>
  ['accounting', orgId, 'accounts', accountId] as const;

export const getJournalEntriesQueryKey = (
  orgId: string,
  params: JournalEntriesQueryInput,
) => ['accounting', orgId, 'journal-entries', params] as const;

export const getJournalEntryQueryKey = (orgId: string, entryId: string) =>
  ['accounting', orgId, 'journal-entries', entryId] as const;

export const getTrialBalanceQueryKey = (
  orgId: string,
  params: TrialBalanceQueryInput,
) => ['accounting', orgId, 'reports', 'trial-balance', params] as const;

export const getProfitAndLossQueryKey = (
  orgId: string,
  params: ProfitAndLossQueryInput,
) => ['accounting', orgId, 'reports', 'profit-and-loss', params] as const;

export const getBalanceSheetQueryKey = (
  orgId: string,
  params: BalanceSheetQueryInput,
) => ['accounting', orgId, 'reports', 'balance-sheet', params] as const;

export const getGeneralLedgerQueryKey = (
  orgId: string,
  params: GeneralLedgerQueryInput,
) => ['accounting', orgId, 'reports', 'general-ledger', params] as const;

/**
 * A 403/404/422 is a permission, unknown-record or validation answer,
 * not a transient failure: do not retry it. Mirrors the dashboard
 * module's retry rule.
 */
const retryRule = (failureCount: number, error: unknown): boolean => {
  if (
    error instanceof ApiError &&
    (error.status === 403 || error.status === 404 || error.status === 422)
  ) {
    return false;
  }
  return failureCount < 2;
};

export function useAccounts(
  orgId: string,
  params: AccountsQueryInput = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getAccountsQueryKey(orgId, params),
    queryFn: async () =>
      normalizeAccounts(
        await apiClient.get(
          `/accounting/organizations/${orgId}/accounts?${buildAccountsQuery(params)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: retryRule,
  });
}

export function useAccount(
  orgId: string,
  accountId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getAccountQueryKey(orgId, accountId),
    queryFn: async () =>
      normalizeAccount(
        await apiClient.get(
          `/accounting/organizations/${orgId}/accounts/${accountId}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: retryRule,
  });
}

export function useJournalEntries(
  orgId: string,
  params: JournalEntriesQueryInput = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getJournalEntriesQueryKey(orgId, params),
    queryFn: async () =>
      normalizeJournalEntries(
        await apiClient.get(
          `/accounting/organizations/${orgId}/journal-entries?${buildJournalEntriesQuery(params)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: retryRule,
  });
}

export function useJournalEntry(
  orgId: string,
  entryId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getJournalEntryQueryKey(orgId, entryId),
    queryFn: async () =>
      normalizeJournalEntry(
        await apiClient.get(
          `/accounting/organizations/${orgId}/journal-entries/${entryId}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: retryRule,
  });
}

export function useTrialBalance(
  orgId: string,
  params: TrialBalanceQueryInput = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getTrialBalanceQueryKey(orgId, params),
    queryFn: async () =>
      normalizeTrialBalance(
        await apiClient.get(
          `/accounting/organizations/${orgId}/reports/trial-balance?${buildTrialBalanceQuery(params)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: retryRule,
  });
}

export function useProfitAndLoss(
  orgId: string,
  params: ProfitAndLossQueryInput,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getProfitAndLossQueryKey(orgId, params),
    queryFn: async () =>
      normalizeProfitAndLoss(
        await apiClient.get(
          `/accounting/organizations/${orgId}/reports/profit-and-loss?${buildProfitAndLossQuery(params)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: retryRule,
  });
}

export function useBalanceSheet(
  orgId: string,
  params: BalanceSheetQueryInput = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getBalanceSheetQueryKey(orgId, params),
    queryFn: async () =>
      normalizeBalanceSheet(
        await apiClient.get(
          `/accounting/organizations/${orgId}/reports/balance-sheet?${buildBalanceSheetQuery(params)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: retryRule,
  });
}

export function useGeneralLedger(
  orgId: string,
  params: GeneralLedgerQueryInput,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getGeneralLedgerQueryKey(orgId, params),
    queryFn: async () =>
      normalizeGeneralLedger(
        await apiClient.get(
          `/accounting/organizations/${orgId}/reports/general-ledger?${buildGeneralLedgerQuery(params)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: retryRule,
  });
}

/* -------------------------------- mutations ------------------------------- */

/**
 * Online-only mutations. The request body is validated with the
 * contracts schema before it leaves the phone; the server validates
 * again and enforces `create:accounting` / `update:accounting`.
 * No PATCH/DELETE mutations exist here: `apiClient` exposes only
 * `get`/`post`, so account/journal update and delete are blocked until
 * the client grows those methods (see TODO.md).
 */
export function useCreateAccount(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateAccountInput) => {
      const body = CreateAccountSchema.parse(input);
      return normalizeAccount(
        await apiClient.post(
          `/accounting/organizations/${orgId}/accounts`,
          body,
        ),
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['accounting', orgId, 'accounts'],
      });
    },
  });
}

export function useCreateJournalEntry(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateJournalEntryInput) => {
      const body = CreateJournalEntrySchema.parse(input);
      return normalizeJournalEntry(
        await apiClient.post(
          `/accounting/organizations/${orgId}/journal-entries`,
          body,
        ),
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['accounting', orgId, 'journal-entries'],
      });
    },
  });
}

export function usePostJournalEntry(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (entryId: string) =>
      normalizeJournalEntry(
        await apiClient.post(
          `/accounting/organizations/${orgId}/journal-entries/${entryId}/post`,
          undefined,
        ),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['accounting', orgId],
      });
    },
  });
}

export function useReverseJournalEntry(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      entryId: string;
      input?: ReverseJournalEntryInput;
    }) => {
      const body = ReverseJournalEntrySchema.parse(args.input ?? {});
      return normalizeJournalEntry(
        await apiClient.post(
          `/accounting/organizations/${orgId}/journal-entries/${args.entryId}/reverse`,
          body,
        ),
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['accounting', orgId],
      });
    },
  });
}
