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
 *
 * Identity scoping (#623 slice 4 cure): the state is tagged with
 * the member + organisation it belongs to, so on an
 * identity-changing render the previous identity's saved or
 * explicitly selected mode is invisible — `ready` is false and
 * no mode is requested until the incoming identity's own
 * preference resolves. The effect re-reads storage; render
 * safety does not wait for it.
 */
export function useRequestedMode(
  memberId: string | undefined,
  orgId: string | undefined,
) {
  const [state, setState] = useState<{
    memberId?: string;
    orgId?: string;
    explicitMode?: string;
    savedMode?: string;
    ready: boolean;
  }>({ ready: false });
  const isCurrent = state.memberId === memberId && state.orgId === orgId;
  const ready = isCurrent ? state.ready : false;
  const savedMode = isCurrent ? state.savedMode : undefined;
  const explicitMode = isCurrent ? state.explicitMode : undefined;

  useEffect(() => {
    let cancelled = false;
    setState((previous) =>
      previous.memberId === memberId && previous.orgId === orgId
        ? { ...previous, savedMode: undefined, ready: false }
        : { memberId, orgId, ready: false },
    );
    if (!memberId || !orgId) {
      setState({ memberId, orgId, ready: true });
      return;
    }
    void readSavedMode(secureStore, memberId, orgId).then((saved) => {
      if (cancelled) return;
      setState((previous) =>
        previous.memberId === memberId && previous.orgId === orgId
          ? { ...previous, savedMode: saved, ready: true }
          : { memberId, orgId, savedMode: saved, ready: true },
      );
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
      setState((previous) =>
        previous.memberId === memberId && previous.orgId === orgId
          ? { ...previous, explicitMode: modeId }
          : { memberId, orgId, explicitMode: modeId, ready: false },
      );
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
        setState((previous) =>
          previous.memberId === memberId && previous.orgId === orgId
            ? { ...previous, savedMode: undefined }
            : previous,
        );
        void clearSavedMode(secureStore, memberId, orgId);
      }
    },
    [memberId, orgId, requested],
  );

  return { ready, requested, selectMode, clearIfStale };
}
