import { useQuery, type QueryKey } from '@tanstack/react-query';
import {
  ModeWorkspaceResponseSchema,
  type ModeWorkspaceResponse,
} from '@avuny/contracts/navigation';
import { apiClient, ApiError } from '../../api/client';
import { shouldEvictNavigationCache } from './lib/navigation-cache';

/**
 * The only file in this feature that knows the transport
 * (#623 slice 1). Default endpoint per the slice-1 prep, pending
 * the coordinator ruling: the workspace endpoint with
 * `platform=mobile`, mirroring web #622, because selection,
 * fallback, multi-application union and never-POS are already
 * server-authoritative there. Reversible: the shell consumes a
 * normalised model, so ruling for the navigation endpoint replaces
 * this file only.
 *
 * No Orval on mobile (the generator scaffold throws by design):
 * the hand-written client plus a schema parse, rejecting a
 * malformed response rather than rendering a mode list the server
 * did not send. On today's real response this returns no modes —
 * `ready.mobile` is false everywhere — and the shell stays hidden.
 */
export function workspacePath(orgId: string, mode?: string): string {
  const params = new URLSearchParams({ platform: 'mobile' });
  if (mode) params.set('mode', mode);
  return `/organizations/${encodeURIComponent(orgId)}/workspace?${params.toString()}`;
}

export const parseModeWorkspace = (data: unknown): ModeWorkspaceResponse =>
  ModeWorkspaceResponseSchema.parse(data);

export type WorkspaceGetter = (path: string) => Promise<unknown>;

export async function fetchModeWorkspace(
  orgId: string,
  mode: string | undefined,
  get: WorkspaceGetter = (path) => apiClient.get(path),
): Promise<ModeWorkspaceResponse> {
  return parseModeWorkspace(await get(workspacePath(orgId, mode)));
}

/** 403/404 are answers, not transients: never retry them. */
export function shouldRetryWorkspace(failureCount: number, error: unknown): boolean {
  const status = error instanceof ApiError ? error.status : undefined;
  return status !== 403 && status !== 404 && failureCount < 2;
}

/**
 * Whether a workspace failure evicts the navigation cache
 * (#623 slice 2): a definitive 403/404 does, a transient or
 * network failure keeps it. See lib/navigation-cache.ts.
 */
export function workspaceErrorEvictsCache(error: unknown): boolean {
  return shouldEvictNavigationCache(
    error instanceof ApiError ? error.status : undefined,
  );
}

/**
 * The workspace answer is per member and per organisation, so the
 * query key carries both: a different member in the same org is a
 * different query, never a cache hit on the previous member's
 * response (#623 slice 4 cure, agent-002 review on PR #1823).
 * It is also per locale (#1286): the server localises the
 * destination labels from Accept-Language, so a language switch
 * is a different query and refetches instead of serving the
 * previous language's More-row labels from cache.
 */
export function modeWorkspaceQueryKey(
  memberId: string | undefined,
  orgId: string | undefined,
  mode: string | undefined,
  locale?: string,
) {
  return [
    'mode-workspace',
    memberId ?? null,
    orgId ?? null,
    mode ?? null,
    locale ?? null,
  ] as const;
}

/**
 * Identity-scoped placeholder (#623 slice 4 cure): previous data
 * may keep rendering only for a mode switch within the SAME
 * member + organisation. On an identity-changing render the
 * previous identity's response is rejected here, before it can
 * reach the shell model — storage eviction in an effect cannot
 * fix a render that already handed it over. A container-supplied
 * navigation-cache response is used only when it belongs to the
 * current organisation (the container additionally binds it to
 * the current member via the cache envelope).
 */
export function scopedWorkspacePlaceholder(args: {
  memberId: string | undefined;
  orgId: string | undefined;
  cached?: ModeWorkspaceResponse;
  previousData?: ModeWorkspaceResponse;
  previousQueryKey?: QueryKey;
}): ModeWorkspaceResponse | undefined {
  const { memberId, orgId, cached, previousData, previousQueryKey } = args;
  if (!memberId || !orgId) return undefined;
  if (cached && cached.orgId === orgId) return cached;
  if (!previousData || previousData.orgId !== orgId) return undefined;
  if (
    previousQueryKey?.[0] === 'mode-workspace' &&
    previousQueryKey[1] === memberId &&
    previousQueryKey[2] === orgId
  ) {
    return previousData;
  }
  return undefined;
}

/**
 * `mode` is a request, not an authority: the server answers with
 * the mode it actually selected. Held (`enabled: false`) until the
 * member + saved preference resolve, so the shell never flashes
 * the server default and then the saved mode. Nothing is treated
 * as fresh beyond the moment (`staleTime: 0`): the answer is per
 * member and per permission.
 *
 * Offline continuity (#623 slice 2): a mode switch changes the
 * query key, so without placeholder data the shell would blank
 * until the new key resolves — and offline it never would. The
 * identity-scoped placeholder above keeps the previous response
 * (which carries every mode) rendering for a mode switch within
 * the same identity, labelled stale by the container, or the
 * persisted navigation cache when the container supplies one.
 * An identity switch gets no placeholder at all. Reconnect
 * refetches; it never clears.
 */
export function useModeWorkspace(
  memberId: string | undefined,
  orgId: string | undefined,
  mode: string | undefined,
  options?: {
    enabled?: boolean;
    placeholderData?: ModeWorkspaceResponse;
    /** App locale; part of the query key (#1286), see above. */
    locale?: string;
  },
) {
  return useQuery({
    queryKey: modeWorkspaceQueryKey(memberId, orgId, mode, options?.locale),
    queryFn: () => fetchModeWorkspace(orgId as string, mode),
    enabled: !!memberId && !!orgId && (options?.enabled ?? true),
    staleTime: 0,
    retry: shouldRetryWorkspace,
    placeholderData: (previousData, previousQuery) =>
      scopedWorkspacePlaceholder({
        memberId,
        orgId,
        cached: options?.placeholderData,
        previousData,
        previousQueryKey: previousQuery?.queryKey,
      }),
    refetchOnReconnect: true,
  });
}
