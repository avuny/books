import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSession } from '../../../lib/auth/session';
import { asyncStorage } from '../../../lib/storage/async-storage';
import { deriveMobileShellModel } from '../lib/mobile-shell-state';
import {
  evictNavigationCache,
  evictNavigationCacheOnIdentityChange,
  readNavigationCache,
  writeNavigationCache,
  type NavigationCacheEnvelope,
  type NavigationCacheIdentity,
  type NavigationCacheStorage,
} from '../lib/navigation-cache';
import type { MobileShellCopy, MobileShellModel } from '../types';
import { useModeWorkspace, workspaceErrorEvictsCache } from '../workspace-api';
import { useRequestedMode } from './use-requested-mode';

/**
 * Container hook for the mobile App Mode shell (#623 slices 1-2):
 * session -> saved preference -> workspace query -> normalised
 * model. On `dev` today `useSession()` returns null (no org, no
 * member), so no query fires and the model is invisible — and
 * since slice 5 the scaffold legacy tabs stay hidden too. When
 * session wiring lands (#439) the same hook starts answering, and the shell appears only once
 * a destination passes both slice-0 gates.
 *
 * Offline continuity (slice 2): the previous response or the
 * persisted navigation cache keeps rendering — labelled stale —
 * while a mode switch refetches or the device is offline,
 * deriving the explicitly selected mode from the all-modes
 * response. Only a live response may clear a stale saved
 * preference or refresh the cache; a definitive 403/404 evicts
 * the cache, a transient failure keeps it.
 *
 * Persistence (slice 4, ruling board #1659 comment 7862121890
 * item 4): the cache persists in AsyncStorage by default (pass
 * `navigationCacheStorage: null` to disable, or a fake in tests).
 * Fresh 30s / hard expiry 7 days; logout and organisation switch
 * evict (identity-change effect below); the envelope holds no
 * tokens or sensitive data. Switching modes touches none of
 * this — local data, PowerSync state and outbox entries are
 * outside this hook entirely.
 *
 * Identity scoping (slice 4 cure, agent-002 review on PR #1823):
 * in-memory data is bound to the current member + organisation
 * BEFORE rendering, not cleared afterwards in an effect. The
 * cache state is tagged with the identity it was read for, the
 * workspace query key and its placeholder are identity-bound
 * (workspace-api.ts), and any response whose org does not match
 * the current identity is rejected before it reaches the model.
 * On an identity-changing render the previous identity's cache
 * and response therefore never render while the incoming
 * request is pending; a mode switch within the same identity
 * still keeps the previous presentation. The eviction effect
 * below only sweeps storage — render safety does not depend on
 * it having run.
 */
export function useMobileShell(options?: {
  navigationCacheStorage?: NavigationCacheStorage | null;
}): {
  model: MobileShellModel;
  copy: MobileShellCopy;
  selectMode: (modeId: string) => void;
  isStalePresentation: boolean;
} {
  const { t, i18n } = useTranslation('navigation');
  const { session } = useSession();
  const memberId = session?.userId;
  const orgId = session?.orgId;
  const cacheStorage =
    options?.navigationCacheStorage === undefined
      ? asyncStorage
      : options.navigationCacheStorage;

  // Logout / organisation switch eviction: when a known identity
  // is replaced (by none, or a different member/org), sweep the
  // previous presentation cache. Declared before the cache-read
  // effect; the sweep preserves the incoming identity's key.
  const previousIdentity = useRef<NavigationCacheIdentity | null>(null);
  useEffect(() => {
    const next =
      memberId && orgId ? { memberId, orgId } : null;
    const previous = previousIdentity.current;
    previousIdentity.current = next;
    if (previous) {
      void evictNavigationCacheOnIdentityChange(
        cacheStorage,
        previous,
        next,
      );
    }
  }, [cacheStorage, memberId, orgId]);
  const { ready, requested, selectMode, clearIfStale } = useRequestedMode(
    memberId,
    orgId,
  );

  // Cache state tagged with the identity it was read for. On an
  // identity-changing render the tag no longer matches, so the
  // previous identity's envelope is invisible to this render —
  // the effect below re-reads for the incoming identity, but
  // safety does not wait for it.
  const [cacheState, setCacheState] = useState<{
    memberId?: string;
    orgId?: string;
    envelope?: NavigationCacheEnvelope;
    ready: boolean;
  }>({ ready: false });
  const cacheStateIsCurrent =
    cacheState.memberId === memberId && cacheState.orgId === orgId;
  const cache =
    cacheStateIsCurrent &&
    memberId &&
    orgId &&
    cacheState.envelope?.memberId === memberId &&
    cacheState.envelope?.orgId === orgId &&
    cacheState.envelope.response.orgId === orgId
      ? cacheState.envelope
      : undefined;
  const cacheReady = cacheStateIsCurrent ? cacheState.ready : false;
  useEffect(() => {
    let cancelled = false;
    setCacheState({ memberId, orgId, ready: false });
    if (!cacheStorage || !memberId || !orgId) {
      setCacheState({ memberId, orgId, ready: true });
      return;
    }
    void readNavigationCache(cacheStorage, memberId, orgId).then(
      (envelope) => {
        if (cancelled) return;
        setCacheState({ memberId, orgId, envelope, ready: true });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [cacheStorage, memberId, orgId]);

  const workspace = useModeWorkspace(memberId, orgId, requested.mode, {
    enabled: ready && cacheReady,
    placeholderData: cache?.response,
    // #1286: server-localised labels are per locale; a language
    // switch must refetch rather than serve cached labels.
    locale: i18n.language,
  });

  // Reject any response that does not belong to the current
  // organisation before it reaches the model or the cache write.
  // (Member binding is carried by the query key + placeholder
  // guard in workspace-api.ts; the response itself has no member
  // field to check.)
  const data =
    workspace.data && orgId && workspace.data.orgId === orgId
      ? workspace.data
      : undefined;
  const isPlaceholder = !!data && workspace.isPlaceholderData;
  const error = workspace.error;

  useEffect(() => {
    if (!data || isPlaceholder) return;
    // Live response only: a stale cache must never delete the
    // saved preference, and only live data refreshes the cache.
    clearIfStale(data);
    if (cacheStorage && memberId && orgId) {
      void writeNavigationCache(cacheStorage, memberId, orgId, data);
    }
    // clearIfStale is stable per requested mode; run per response.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, isPlaceholder]);

  useEffect(() => {
    if (error && workspaceErrorEvictsCache(error)) {
      setCacheState((previous) =>
        previous.memberId === memberId && previous.orgId === orgId
          ? { ...previous, envelope: undefined }
          : previous,
      );
      void evictNavigationCache(cacheStorage, memberId, orgId);
    }
  }, [error, cacheStorage, memberId, orgId]);

  const model = useMemo(() => {
    if (data && !isPlaceholder) {
      return deriveMobileShellModel(data, {
        presentation: { source: 'live' },
      });
    }
    const cachedResponse = data ?? cache?.response;
    if (!cachedResponse) return deriveMobileShellModel(undefined);
    return deriveMobileShellModel(cachedResponse, {
      selectedModeIdOverride: requested.mode,
      presentation: {
        source: 'cache',
        ...(cache ? { fetchedAt: cache.fetchedAt } : {}),
      },
    });
  }, [data, isPlaceholder, cache, requested.mode]);

  const copy: MobileShellCopy = {
    selectorLabel: t('switcherLabel'),
    moreLabel: t('more'),
    lockedLabel: t('locked'),
    staleLabel: t('staleNavigation'),
  };
  return {
    model,
    copy,
    selectMode,
    isStalePresentation:
      model.visible && model.presentation.source === 'cache',
  };
}
