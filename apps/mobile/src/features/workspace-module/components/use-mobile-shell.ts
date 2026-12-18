import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSession } from '../../../lib/auth/session';
import { deriveMobileShellModel } from '../lib/mobile-shell-state';
import {
  evictNavigationCache,
  readNavigationCache,
  writeNavigationCache,
  type NavigationCacheEnvelope,
  type NavigationCacheStorage,
} from '../lib/navigation-cache';
import type { MobileShellCopy, MobileShellModel } from '../types';
import { useModeWorkspace, workspaceErrorEvictsCache } from '../workspace-api';
import { useRequestedMode } from './use-requested-mode';

/**
 * Container hook for the mobile App Mode shell (#623 slices 1-2):
 * session -> saved preference -> workspace query -> normalised
 * model. On `dev` today `useSession()` returns null (no org, no
 * member), so no query fires and the model is invisible — the
 * legacy tabs render unchanged. When session wiring lands (#439)
 * the same hook starts answering, and the shell appears only once
 * a destination passes both slice-0 gates.
 *
 * Offline continuity (slice 2): the previous response (or the
 * persisted navigation cache, once a storage adapter is ruled and
 * supplied) keeps rendering — labelled stale — while a mode
 * switch refetches or the device is offline, deriving the
 * explicitly selected mode from the all-modes response. Only a
 * live response may clear a stale saved preference or refresh the
 * cache; a definitive 403/404 evicts the cache, a transient
 * failure keeps it. No storage adapter is wired by default, so
 * today nothing persists across restarts.
 */
export function useMobileShell(options?: {
  navigationCacheStorage?: NavigationCacheStorage | null;
}): {
  model: MobileShellModel;
  copy: MobileShellCopy;
  selectMode: (modeId: string) => void;
  isStalePresentation: boolean;
} {
  const { t } = useTranslation('navigation');
  const { session } = useSession();
  const memberId = session?.userId;
  const orgId = session?.orgId;
  const cacheStorage = options?.navigationCacheStorage ?? null;
  const { ready, requested, selectMode, clearIfStale } = useRequestedMode(
    memberId,
    orgId,
  );

  const [cache, setCache] = useState<NavigationCacheEnvelope | undefined>(
    undefined,
  );
  const [cacheReady, setCacheReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setCache(undefined);
    setCacheReady(false);
    if (!cacheStorage || !memberId || !orgId) {
      setCacheReady(true);
      return;
    }
    void readNavigationCache(cacheStorage, memberId, orgId).then(
      (envelope) => {
        if (cancelled) return;
        setCache(envelope);
        setCacheReady(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [cacheStorage, memberId, orgId]);

  const workspace = useModeWorkspace(orgId, requested.mode, {
    enabled: ready && cacheReady,
    placeholderData: cache?.response,
  });

  const data = workspace.data;
  const isPlaceholder = workspace.isPlaceholderData;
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
      setCache(undefined);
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
