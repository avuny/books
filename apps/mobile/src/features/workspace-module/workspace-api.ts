import { keepPreviousData, useQuery } from '@tanstack/react-query';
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
 * `mode` is a request, not an authority: the server answers with
 * the mode it actually selected. Held (`enabled: false`) until the
 * member + saved preference resolve, so the shell never flashes
 * the server default and then the saved mode. Nothing is treated
 * as fresh beyond the moment (`staleTime: 0`): the answer is per
 * member and per permission.
 *
 * Offline continuity (#623 slice 2): a mode switch changes the
 * query key, so without placeholder data the shell would blank
 * until the new key resolves — and offline it never would.
 * `placeholderData` keeps the previous response (which carries
 * every mode) rendering, labelled stale by the container, or the
 * persisted navigation cache when the container supplies one.
 * Reconnect refetches; it never clears.
 */
export function useModeWorkspace(
  orgId: string | undefined,
  mode: string | undefined,
  options?: {
    enabled?: boolean;
    placeholderData?: ModeWorkspaceResponse;
  },
) {
  return useQuery({
    queryKey: ['mode-workspace', orgId ?? null, mode ?? null],
    queryFn: () => fetchModeWorkspace(orgId as string, mode),
    enabled: !!orgId && (options?.enabled ?? true),
    staleTime: 0,
    retry: shouldRetryWorkspace,
    placeholderData: options?.placeholderData ?? keepPreviousData,
    refetchOnReconnect: true,
  });
}
