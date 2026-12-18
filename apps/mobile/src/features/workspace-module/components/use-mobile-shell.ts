import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSession } from '../../../lib/auth/session';
import { deriveMobileShellModel } from '../lib/mobile-shell-state';
import type { MobileShellCopy, MobileShellModel } from '../types';
import { useModeWorkspace } from '../workspace-api';
import { useRequestedMode } from './use-requested-mode';

/**
 * Container hook for the mobile App Mode shell (#623 slice 1):
 * session -> saved preference -> workspace query -> normalised
 * model. On `dev` today `useSession()` returns null (no org, no
 * member), so no query fires and the model is invisible — the
 * legacy tabs render unchanged. When session wiring lands (#439)
 * the same hook starts answering, and the shell appears only once
 * a destination passes both slice-0 gates.
 */
export function useMobileShell(): {
  model: MobileShellModel;
  copy: MobileShellCopy;
  selectMode: (modeId: string) => void;
} {
  const { t } = useTranslation('navigation');
  const { session } = useSession();
  const { ready, requested, selectMode, clearIfStale } = useRequestedMode(
    session?.userId,
    session?.orgId,
  );
  const workspace = useModeWorkspace(session?.orgId, requested.mode, {
    enabled: ready,
  });

  const data = workspace.data;
  useEffect(() => {
    if (data) clearIfStale(data);
    // clearIfStale is stable per requested mode; run per response.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const model = useMemo(() => deriveMobileShellModel(data), [data]);
  const copy: MobileShellCopy = {
    selectorLabel: t('switcherLabel'),
    moreLabel: t('more'),
    lockedLabel: t('locked'),
  };
  return { model, copy, selectMode };
}
