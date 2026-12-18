import { useCallback, useEffect, useState } from 'react';
import { secureStore } from '../../../lib/auth/secure-store';
import {
  clearSavedMode,
  readSavedMode,
  resolveRequestedMode,
  savedModeIsStale,
  writeSavedMode,
  type RequestedMode,
} from '../lib/mode-preference';

/**
 * Async SecureStore version of web's requested-mode hook
 * (#623 slice 1). `ready` stays false until the saved preference
 * resolves (or there is no member to key it by), so the workspace
 * query is held and the shell never flashes the server default
 * then the saved mode. Selecting a mode persists it — except POS,
 * which `writeSavedMode` refuses by rule.
 */
export function useRequestedMode(
  memberId: string | undefined,
  orgId: string | undefined,
) {
  const [explicitMode, setExplicitMode] = useState<string | undefined>(
    undefined,
  );
  const [savedMode, setSavedMode] = useState<string | undefined>(undefined);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setSavedMode(undefined);
    if (!memberId || !orgId) {
      setReady(true);
      return;
    }
    void readSavedMode(secureStore, memberId, orgId).then((saved) => {
      if (cancelled) return;
      setSavedMode(saved);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [memberId, orgId]);

  const requested: RequestedMode = resolveRequestedMode({
    explicitMode,
    savedMode,
  });

  const selectMode = useCallback(
    (modeId: string) => {
      setExplicitMode(modeId);
      if (memberId && orgId) {
        void writeSavedMode(secureStore, memberId, orgId, modeId);
      }
    },
    [memberId, orgId],
  );

  /** Clear a saved mode the server fell back from; never overwrite it. */
  const clearIfStale = useCallback(
    (response: { fallbackApplied: boolean; selectedModeId: string }) => {
      if (!memberId || !orgId) return;
      if (savedModeIsStale({ requested, ...response })) {
        setSavedMode(undefined);
        void clearSavedMode(secureStore, memberId, orgId);
      }
    },
    [memberId, orgId, requested],
  );

  return { ready, requested, selectMode, clearIfStale };
}
