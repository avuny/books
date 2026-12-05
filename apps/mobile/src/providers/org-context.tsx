import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useSession } from '../lib/auth/session';
import { useMyOrganizations } from '../features/organization-module/orgs-api';
import type { MyOrganizationDto } from '../features/organization-module/types';
import { resolveOrgId } from './resolve-org';

/**
 * Current-organization context. The tab shell needs one org id for the
 * per-org hooks (`useSidebar`, `useDashboardLayout`, ...); there is no
 * org id in the tab routes — the `(tabs)` group is not nested under
 * `organization/[orgId]/` — so the shell owns the selection instead.
 *
 * Source of truth: `GET /organization-users/me/organizations`
 * (`useMyOrganizations`, real endpoint, most recent first). Nothing is
 * invented: no user/profile data, no default org id. Until the list
 * loads (or the user has no orgs) `orgId` is `null` and per-org queries
 * stay disabled.
 *
 * Selection is in-memory only, like the locale choice (no AsyncStorage
 * in the dependencies; SecureStore is for secrets, not preferences).
 * The More screen's org switcher calls `setOrgId`; the selection is
 * kept while the org is still in the list, otherwise the first org
 * wins again (see `resolveOrgId`).
 *
 * The query is gated on a session: without a signed-in user there is
 * no per-user endpoint to call. Sign-in itself is scaffold-only
 * (`useSession()` returns null until wired), so on a fresh install
 * this provider simply reports no orgs.
 */
export interface OrgContextValue {
  /** Current org id, or null when unknown / the user has no orgs. */
  orgId: string | null;
  setOrgId: (orgId: string | null) => void;
  organizations: MyOrganizationDto[];
  isLoading: boolean;
  /** True when the org list query failed. */
  isError: boolean;
  /** Re-fetch the org list. */
  refetch: () => void;
}

const OrgContext = createContext<OrgContextValue | null>(null);

export function OrgProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const { data, isPending, isError, refetch } = useMyOrganizations({
    enabled: session !== null,
  });
  const organizations = data ?? [];
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const orgId = resolveOrgId(organizations, selectedOrgId);

  const value = useMemo<OrgContextValue>(
    () => ({
      orgId,
      setOrgId: setSelectedOrgId,
      organizations,
      isLoading: isPending,
      isError,
      refetch: () => void refetch(),
    }),
    [orgId, organizations, isPending, isError, refetch],
  );

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

/** Current org. Throws outside `OrgProvider` — a screen without an org context is a wiring bug, not an empty state. */
export function useOrg(): OrgContextValue {
  const ctx = useContext(OrgContext);
  if (!ctx) {
    throw new Error('useOrg must be used inside OrgProvider');
  }
  return ctx;
}
