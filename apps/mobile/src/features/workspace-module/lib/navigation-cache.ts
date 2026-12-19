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
 * Storage is injected (same shape as the mode preference, plus an
 * optional key listing for prefix sweeps). Slice 4 wires the ruled
 * concrete adapter — AsyncStorage via `src/lib/storage/async-storage.ts`
 * (coordinator ruling, board #1659 comment 7862121890 item 4); the
 * preference store is for secrets and a full response can exceed
 * its per-value limits. The envelope holds no tokens or sensitive
 * data: the response is schema-parsed before persisting, so only
 * contract fields can land in storage.
 *
 * Ruled staleness defaults (same ruling): fresh for 30s, a cached
 * shell is labelled stale whenever it renders, and the envelope
 * hard-expires after 7 days. A definitive 403/404 evicts at once —
 * revocation must not be papered over by stale presentation —
 * while a transient/network failure keeps the cache. Logout and
 * organisation switch evict too (`evictNavigationCacheOnIdentityChange`).
 */
export interface NavigationCacheStorage extends ModePreferenceStorage {
  /** All keys in the store, when the adapter can list them. */
  keys?: () => Promise<readonly string[]>;
}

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

export const NAVIGATION_CACHE_KEY_PREFIX = 'avuny.nav-cache.v1.';

export function navigationCacheKey(memberId: string, orgId: string): string {
  return `${NAVIGATION_CACHE_KEY_PREFIX}${memberId}.${orgId}`;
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
  const key = navigationCacheKey(memberId, orgId);
  try {
    const raw = await storage.get(key);
    const envelope = parseNavigationCache(raw, memberId, orgId, now);
    if (!envelope && raw) {
      // Corrupt, foreign or hard-expired: absent means evicted, so
      // a dead envelope cannot linger past the 7-day hard expiry.
      await storage.remove(key).catch(() => undefined);
    }
    return envelope;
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
  // Schema-parse before persisting: unknown fields (a token or
  // anything else a caller attached at runtime) are stripped, so
  // only contract presentation data can reach storage.
  const parsed = ModeWorkspaceResponseSchema.safeParse(response);
  if (!parsed.success || parsed.data.orgId !== orgId) return false;
  const envelope: NavigationCacheEnvelope = {
    v: 1,
    memberId,
    orgId,
    platform: 'mobile',
    fetchedAt: now,
    response: parsed.data,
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

export interface NavigationCacheIdentity {
  memberId: string;
  orgId: string;
}

/**
 * Logout / organisation-switch eviction (#623 slice 4, ruling
 * 7862121890 item 4): when a known identity is replaced — by no
 * identity (logout) or by a different member/org (switch) — every
 * navigation-cache entry goes, so one member/org's presentation
 * never renders for another. The incoming identity's own key is
 * preserved (a switch back may legitimately reuse it, and an
 * in-flight read/write for the new identity must not be deleted
 * under it). Only this feature's key prefix is swept: local data,
 * PowerSync state, outbox entries and the mode preference are
 * never touched. First login (no previous identity) and an
 * unchanged identity evict nothing. Without key listing, the
 * previous identity's entry is evicted directly.
 *
 * Returns the keys removed, for tests and logging.
 */
export async function evictNavigationCacheOnIdentityChange(
  storage: NavigationCacheStorage | null | undefined,
  previous: NavigationCacheIdentity | null | undefined,
  next: NavigationCacheIdentity | null | undefined,
): Promise<string[]> {
  if (!storage || !previous) return [];
  if (
    next &&
    next.memberId === previous.memberId &&
    next.orgId === previous.orgId
  ) {
    return [];
  }
  const keepKey = next
    ? navigationCacheKey(next.memberId, next.orgId)
    : undefined;
  const removed: string[] = [];
  try {
    const candidates = storage.keys
      ? (await storage.keys()).filter((key) =>
          key.startsWith(NAVIGATION_CACHE_KEY_PREFIX),
        )
      : [navigationCacheKey(previous.memberId, previous.orgId)];
    for (const key of candidates) {
      if (key === keepKey) continue;
      await storage.remove(key);
      removed.push(key);
    }
  } catch {
    // Best-effort: a leftover envelope is keyed to its member+org
    // and hard-expires; it is never rendered for another identity.
  }
  return removed;
}
