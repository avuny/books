import {
  ModeWorkspaceResponseSchema,
  type ModeWorkspaceResponse,
} from '@avuny/contracts/navigation';
import type { ModePreferenceStorage } from './mode-preference';

/**
 * Presentation-only navigation cache (#623 slice 2).
 *
 * One workspace response already carries every available mode's
 * sections, so one cached response can derive any mode's shell
 * locally while offline. The cache stores the server response
 * verbatim and is never edited into authority: derivation still
 * dual-gates destinations, locked entries stay signposts, and every
 * destination endpoint re-authorizes. It can only ever show
 * presentation the server once offered this member in this org.
 *
 * Storage is injected (same shape as the mode preference) and no
 * concrete adapter is wired yet: which store holds this envelope
 * is a coordinator ruling still owed (proposed default in the PR:
 * AsyncStorage; the preference store is for secrets and a full
 * response can exceed its per-value limits). Until ruled, callers
 * pass no storage and nothing is persisted.
 *
 * Proposed staleness defaults, also pending that ruling: a cached
 * shell is labelled stale whenever it renders, and the envelope
 * hard-expires after 7 days. A definitive 403/404 evicts at once —
 * revocation must not be papered over by stale presentation —
 * while a transient/network failure keeps the cache.
 */
export type NavigationCacheStorage = ModePreferenceStorage;

export interface NavigationCacheEnvelope {
  v: 1;
  memberId: string;
  orgId: string;
  platform: 'mobile';
  /** Epoch milliseconds when the live response was received. */
  fetchedAt: number;
  response: ModeWorkspaceResponse;
}

export const NAVIGATION_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** Younger than this a cache read still counts as fresh. */
export const NAVIGATION_CACHE_FRESH_MS = 30 * 1000;

export function navigationCacheKey(memberId: string, orgId: string): string {
  return `avuny.nav-cache.v1.${memberId}.${orgId}`;
}

export type NavigationCacheClass = 'fresh' | 'stale' | 'expired';

export function classifyNavigationCache(
  envelope: Pick<NavigationCacheEnvelope, 'fetchedAt'>,
  now: number,
): NavigationCacheClass {
  const age = now - envelope.fetchedAt;
  if (age > NAVIGATION_CACHE_MAX_AGE_MS) return 'expired';
  if (age <= NAVIGATION_CACHE_FRESH_MS) return 'fresh';
  return 'stale';
}

/**
 * Parse a stored envelope for exactly this member + org. Anything
 * corrupt, foreign, schema-invalid or expired is absent, never
 * rendered.
 */
export function parseNavigationCache(
  raw: string | null | undefined,
  memberId: string,
  orgId: string,
  now: number,
): NavigationCacheEnvelope | undefined {
  if (!raw) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!parsed || typeof parsed !== 'object') return undefined;
  const envelope = parsed as Partial<NavigationCacheEnvelope>;
  if (
    envelope.v !== 1 ||
    envelope.memberId !== memberId ||
    envelope.orgId !== orgId ||
    envelope.platform !== 'mobile' ||
    typeof envelope.fetchedAt !== 'number' ||
    !Number.isFinite(envelope.fetchedAt)
  ) {
    return undefined;
  }
  const response = ModeWorkspaceResponseSchema.safeParse(envelope.response);
  if (!response.success) return undefined;
  if (response.data.orgId !== orgId) return undefined;
  const valid: NavigationCacheEnvelope = {
    v: 1,
    memberId,
    orgId,
    platform: 'mobile',
    fetchedAt: envelope.fetchedAt,
    response: response.data,
  };
  return classifyNavigationCache(valid, now) === 'expired'
    ? undefined
    : valid;
}

export async function readNavigationCache(
  storage: NavigationCacheStorage | null | undefined,
  memberId: string | undefined,
  orgId: string | undefined,
  now: number = Date.now(),
): Promise<NavigationCacheEnvelope | undefined> {
  if (!storage || !memberId || !orgId) return undefined;
  try {
    return parseNavigationCache(
      await storage.get(navigationCacheKey(memberId, orgId)),
      memberId,
      orgId,
      now,
    );
  } catch {
    return undefined;
  }
}

export async function writeNavigationCache(
  storage: NavigationCacheStorage | null | undefined,
  memberId: string | undefined,
  orgId: string | undefined,
  response: ModeWorkspaceResponse,
  now: number = Date.now(),
): Promise<boolean> {
  if (!storage || !memberId || !orgId || response.orgId !== orgId) {
    return false;
  }
  const envelope: NavigationCacheEnvelope = {
    v: 1,
    memberId,
    orgId,
    platform: 'mobile',
    fetchedAt: now,
    response,
  };
  try {
    await storage.set(
      navigationCacheKey(memberId, orgId),
      JSON.stringify(envelope),
    );
    return true;
  } catch {
    return false;
  }
}

export async function evictNavigationCache(
  storage: NavigationCacheStorage | null | undefined,
  memberId: string | undefined,
  orgId: string | undefined,
): Promise<void> {
  if (!storage || !memberId || !orgId) return;
  try {
    await storage.remove(navigationCacheKey(memberId, orgId));
  } catch {
    // Best-effort: an expired/foreign envelope is never rendered,
    // and the next live response overwrites it.
  }
}

/**
 * Eviction rule: only a definitive 403/404 (the server answered
 * "not for you / not there") evicts. Transient and network
 * failures (no status, 5xx) keep the cache — that is the whole
 * point of offline continuity.
 */
export function shouldEvictNavigationCache(
  status: number | undefined,
): boolean {
  return status === 403 || status === 404;
}
