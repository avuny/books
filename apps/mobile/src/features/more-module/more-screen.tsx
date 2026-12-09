/**
 * More screen — container. Owns all data and builds all copy; the view
 * (`more-view.tsx`) is pure.
 *
 * Data:
 * - Organisations: the shared `OrgProvider` (`useOrg()` in
 *   `src/providers/org-context.tsx`) — `GET
 *   /organization-users/me/organizations`. Switching orgs here calls
 *   `setOrgId`, so the shell, the Create sheet and the Home screen
 *   move with it. Switching also POSTs
 *   `/organization-users/me/organizations/{orgId}/touch` — the real
 *   "mark most recently used" endpoint — best-effort: a failure
 *   (offline, 404) never blocks the switch, which is local.
 * - Launcher: `useSidebar(orgId)` (GET /sidebar/{orgId}/sidebar), the
 *   only client-facing endpoint combining permissions + enabled
 *   modules. Grouped by `./lib/grouping.ts`; only returned modules show.
 *   Rows are then filtered by `./lib/launcher.ts`: only modules with
 *   a real mobile destination render (a module with no screen must
 *   not appear as usable), and — once `useMyPermissions` has loaded —
 *   only modules the caller can `read:`. When permissions have not
 *   loaded the sidebar rows stay: the sidebar is already
 *   server-filtered, so navigation fails open while creates fail
 *   closed. The orphan accounting screens (banking, journal entries,
 *   reports) are appended as sub-rows under `accounting`, gated on
 *   `read:accounting` (no finer key exists in the registry).
 * - Org switching: switching with a non-empty outbox warns first
 *   (`getOrgSwitchWarning` + blocking Dialog, same pattern as
 *   sign-out) — the drain's safety across an org change is
 *   unverified, so the switch never proceeds silently.
 * - Sync counts: real local outbox counts (`getOutboxCounts()`).
 *   `lastSyncedAt` is NOT wired: it lives in the `sync_state` table
 *   (`lastSyncAt`) but there is no reader for it and no session/user id
 *   on mobile yet (`useSession()` is still scaffold, returns null) to
 *   scope the row — the settings tab passes null for the same reason.
 *   `SyncStatusView` therefore shows counts with no "last synced" time.
 *   Its retry re-reads the outbox; promote/recover are not wired here
 *   (promotion needs capture listing + org/device context — sync-screen
 *   scope, not More).
 *
 * Copy: real contract keys (`organization:dashboard.userMenu.signOut`,
 * `user:settings.header`, `common:actions.cancel`,
 * `common:combobox.retry`, `sync:status.title`). There is no `more`
 * locale module in contracts, so More-specific strings live under
 * `common:more.*` (Phase 5 i18n fix) — the same namespace the calls
 * already used, now with en+ar values instead of inline defaults.
 * Module labels are unaffected (the server localises them).
 *
 * Sign-out: `getSignOutWarning()` runs first. No pending writes →
 * `onSignOut()` at once. Pending writes → a blocking Dialog shows the
 * warning and sign-out happens only if the user confirms. The guard is
 * never bypassed. What sign-out DOES is the route's job (`onSignOut`):
 * no token-clearing exists in the app yet (auth is scaffold), so until
 * the route wires it the row can only warn, never sign out.
 *
 * The feature never navigates: module rows call `onOpenModule(key)`
 * and the route decides. No mobile destination exists yet for any
 * module except Items and Sales Orders (the `(tabs)` routes); the
 * route maps those two, the rest are callback-only for now.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { isLocale } from '@avuny/i18n';
import type { MyOrganizationDto } from '@avuny/contracts/organization-user';
import { useSidebar } from '../sidebar-module/sidebar-api';
import { useMyPermissions } from '../permissions-module/permissions-api';
import { apiClient } from '../../api/client';
import { useOrg } from '../../providers/org-context';
import { getOutboxCounts } from '../../lib/db/outbox';
import {
  getOrgSwitchWarning,
  getSignOutWarning,
  hasPendingOutbox,
} from '../../lib/sync/signout';
import { setLocale } from '../../i18n';
import { useLocale } from '../../i18n/use-locale';
import { setTheme, useTheme, type ThemePreference } from '../../theme';
import { groupSidebar } from './lib/grouping';
import {
  filterLauncherSections,
  type AccountingSubRowLabels,
} from './lib/launcher';
import { MoreView } from './more-view';
import type {
  Locale,
  MoreCopy,
  MoreModuleKey,
  MoreScreenProps,
} from './types';

/**
 * Mark an org most recently used on the server. Best-effort: the
 * switch itself is local state and must never fail because of this.
 */
async function touchMembership(orgId: string): Promise<void> {
  try {
    await apiClient.post(
      `/organization-users/me/organizations/${orgId}/touch`,
      {},
    );
  } catch {
    // Offline or not a member (any more) — recency is a nice-to-have.
  }
}

function buildCopy(
  t: (key: string, defaultValue?: string) => string,
): MoreCopy {
  return {
    title: t('more.title'),
    organizationLabel: t('more.organization.label'),
    organizationTitle: t('more.organization.title'),
    organizationPlaceholder: t(
      'more.organization.placeholder',
    ),
    sections: {
      business: t('more.sections.business'),
      inventory: t('more.sections.inventory'),
      finance: t('more.sections.finance'),
      peopleOperations: t(
        'more.sections.peopleOperations',
      ),
      administration: t('more.sections.administration'),
    },
    modulesEmptyTitle: t('more.modules.empty.title'),
    modulesEmptyDescription: t(
      'more.modules.empty.description',
    ),
    modulesErrorMessage: t('more.modules.error'),
    noOrganizationTitle: t(
      'more.organizations.empty.title',
    ),
    noOrganizationDescription: t(
      'more.organizations.empty.description',
    ),
    organizationsErrorMessage: t(
      'more.organizations.error',
    ),
    settingsTitle: t('user:settings.header', 'Settings'),
    themeLabel: t('more.theme.label'),
    themeTitle: t('more.theme.title'),
    themeLight: t('more.theme.light'),
    themeDark: t('more.theme.dark'),
    themeSystem: t('more.theme.system'),
    languageLabel: t('more.language.label'),
    languageTitle: t('more.language.title'),
    languageEnglish: t('more.language.english'),
    languageArabic: t('more.language.arabic'),
    restartNotice: t('more.language.restartNotice'),
    syncTitle: t('sync:status.title'),
    syncUnavailable: t(
      'more.sync.unavailable',
    ),
    signOutLabel: t('organization:dashboard.userMenu.signOut', 'Sign out'),
    orgSwitchTitle: t('organization:actions.switch', 'Switch organization'),
    orgSwitchConfirmLabel: t(
      'organization:actions.switch',
      'Switch organization',
    ),
    cancelLabel: t('common:actions.cancel', 'Cancel'),
    retryLabel: t('common:combobox.retry', 'Retry'),
  };
}

interface MoreScreenContentProps {
  copy: MoreCopy;
  orgId: string;
  organizations: readonly MyOrganizationDto[];
  onSelectOrg: (orgId: string) => void;
  onRetryOrgs: () => void;
  themePreference: ThemePreference;
  onSelectTheme: (preference: ThemePreference) => void;
  locale: Locale;
  onSelectLocale: (locale: Locale) => void;
  restartNotice: string | null;
  accountingLabels: AccountingSubRowLabels;
  orgSwitchDialogOpen: boolean;
  orgSwitchWarning: string | null;
  onOrgSwitchConfirm: () => void;
  onOrgSwitchCancel: () => void;
  signOutDialogOpen: boolean;
  signOutWarning: string | null;
  onSignOutPress: () => void;
  onSignOutConfirm: () => void;
  onSignOutCancel: () => void;
  onOpenModule: (moduleKey: MoreModuleKey) => void;
}

/**
 * Inner container, mounted only once an org is known — `useSidebar`
 * must never be called with an empty org id.
 */
function MoreScreenContent({
  copy,
  orgId,
  organizations,
  onSelectOrg,
  onRetryOrgs,
  themePreference,
  onSelectTheme,
  locale,
  onSelectLocale,
  restartNotice,
  accountingLabels,
  orgSwitchDialogOpen,
  orgSwitchWarning,
  onOrgSwitchConfirm,
  onOrgSwitchCancel,
  signOutDialogOpen,
  signOutWarning,
  onSignOutPress,
  onSignOutConfirm,
  onSignOutCancel,
  onOpenModule,
}: MoreScreenContentProps) {
  const sidebar = useSidebar(orgId);
  const permissions = useMyPermissions(orgId);
  const syncCounts = useQuery({
    queryKey: ['more', orgId, 'outbox-counts'],
    queryFn: getOutboxCounts,
    staleTime: 30_000,
  });

  return (
    <MoreView
      copy={copy}
      organizations={organizations}
      selectedOrgId={orgId}
      onSelectOrg={onSelectOrg}
      orgsLoading={false}
      orgsError={false}
      onRetryOrgs={onRetryOrgs}
      sections={
        sidebar.data
          ? filterLauncherSections(
              groupSidebar(sidebar.data),
              permissions.data,
              accountingLabels,
            )
          : []
      }
      sidebarLoading={sidebar.isPending}
      sidebarError={sidebar.isError}
      onRetrySidebar={() => void sidebar.refetch()}
      themePreference={themePreference}
      onSelectTheme={onSelectTheme}
      locale={locale}
      onSelectLocale={onSelectLocale}
      restartNotice={restartNotice}
      syncCounts={
        syncCounts.data
          ? {
              pendingCount: syncCounts.data.pending,
              failedCount: syncCounts.data.failed,
            }
          : null
      }
      syncCountsError={syncCounts.isError}
      onRetrySyncCounts={() => void syncCounts.refetch()}
      orgSwitchDialogOpen={orgSwitchDialogOpen}
      orgSwitchWarning={orgSwitchWarning}
      onOrgSwitchConfirm={onOrgSwitchConfirm}
      onOrgSwitchCancel={onOrgSwitchCancel}
      signOutDialogOpen={signOutDialogOpen}
      signOutWarning={signOutWarning}
      onSignOutPress={onSignOutPress}
      onSignOutConfirm={onSignOutConfirm}
      onSignOutCancel={onSignOutCancel}
      onOpenModule={onOpenModule}
    />
  );
}

export function MoreScreen({ onOpenModule, onSignOut }: MoreScreenProps) {
  const { t } = useTranslation();
  const orgCtx = useOrg();
  const { preference: themePreference } = useTheme();
  const { locale } = useLocale();
  const [signOutWarning, setSignOutWarning] = useState<string | null>(null);
  const [signOutDialogOpen, setSignOutDialogOpen] = useState(false);
  const [pendingOrgId, setPendingOrgId] = useState<string | null>(null);
  const [orgSwitchWarning, setOrgSwitchWarning] = useState<string | null>(
    null,
  );
  const [orgSwitchDialogOpen, setOrgSwitchDialogOpen] = useState(false);
  // True after a locale switch that flips the layout direction: the
  // strings change at once, the layout follows on the next restart
  // (there is no reload API in the app — see src/i18n/index.ts).
  // Cleared on any switch that does not flip the direction.
  const [showRestartNotice, setShowRestartNotice] = useState(false);

  const copy = buildCopy((key, defaultValue) =>
    defaultValue === undefined ? t(key) : t(key, defaultValue),
  );
  // Labels for the synthesised accounting sub-rows (banking, journal
  // entries, reports). They are real contracts keys now (Phase 5 i18n
  // fix added `accounting:banking.*` / `journalList.*` / `reports.*`).
  const accountingLabels: AccountingSubRowLabels = {
    banking: t('accounting:banking.title'),
    journalEntries: t('accounting:journalList.title'),
    reports: t('accounting:reports.title'),
  };

  const organizations = orgCtx.organizations;
  const effectiveOrgId = orgCtx.orgId;

  /**
   * Org-switch guard (same Dialog pattern as sign-out): a non-empty
   * outbox warns first and the switch only proceeds on confirm —
   * never silently. `doSelectOrg` is the actual switch (provider
   * selection + best-effort `touchMembership`).
   */
  const doSelectOrg = (orgId: string) => {
    orgCtx.setOrgId(orgId);
    void touchMembership(orgId);
  };

  const handleSelectOrg = async (orgId: string) => {
    if (await hasPendingOutbox()) {
      setPendingOrgId(orgId);
      setOrgSwitchWarning(await getOrgSwitchWarning());
      setOrgSwitchDialogOpen(true);
      return;
    }
    doSelectOrg(orgId);
  };

  const handleOrgSwitchConfirm = () => {
    setOrgSwitchDialogOpen(false);
    setOrgSwitchWarning(null);
    if (pendingOrgId) doSelectOrg(pendingOrgId);
    setPendingOrgId(null);
  };

  const handleOrgSwitchCancel = () => {
    setOrgSwitchDialogOpen(false);
    setOrgSwitchWarning(null);
    setPendingOrgId(null);
  };

  const handleSelectTheme = (preference: ThemePreference) => {
    setTheme(preference);
  };

  const handleSelectLocale = async (next: Locale) => {
    if (!isLocale(next)) return;
    const { directionChanged } = await setLocale(next);
    setShowRestartNotice(directionChanged);
  };

  const handleSignOutPress = async () => {
    const warning = await getSignOutWarning();
    if (!warning) {
      onSignOut?.();
      return;
    }
    setSignOutWarning(warning);
    setSignOutDialogOpen(true);
  };

  const handleSignOutConfirm = () => {
    setSignOutDialogOpen(false);
    setSignOutWarning(null);
    onSignOut?.();
  };

  const handleSignOutCancel = () => {
    setSignOutDialogOpen(false);
    setSignOutWarning(null);
  };

  const handleOpenModule = (moduleKey: MoreModuleKey) => {
    onOpenModule?.(moduleKey);
  };

  if (!effectiveOrgId) {
    return (
      <MoreView
        copy={copy}
        organizations={organizations}
        selectedOrgId={null}
        onSelectOrg={handleSelectOrg}
        orgsLoading={orgCtx.isLoading}
        orgsError={orgCtx.isError}
        onRetryOrgs={() => orgCtx.refetch()}
        sections={[]}
        sidebarLoading={false}
        sidebarError={false}
        onRetrySidebar={() => undefined}
        themePreference={themePreference}
        onSelectTheme={handleSelectTheme}
        locale={locale}
        onSelectLocale={handleSelectLocale}
        restartNotice={showRestartNotice ? copy.restartNotice : null}
        syncCounts={null}
        syncCountsError={false}
        onRetrySyncCounts={() => undefined}
        orgSwitchDialogOpen={orgSwitchDialogOpen}
        orgSwitchWarning={orgSwitchWarning}
        onOrgSwitchConfirm={handleOrgSwitchConfirm}
        onOrgSwitchCancel={handleOrgSwitchCancel}
        signOutDialogOpen={signOutDialogOpen}
        signOutWarning={signOutWarning}
        onSignOutPress={() => void handleSignOutPress()}
        onSignOutConfirm={handleSignOutConfirm}
        onSignOutCancel={handleSignOutCancel}
        onOpenModule={handleOpenModule}
      />
    );
  }

  return (
    <MoreScreenContent
      copy={copy}
      orgId={effectiveOrgId}
      organizations={organizations}
      onSelectOrg={handleSelectOrg}
      onRetryOrgs={() => orgCtx.refetch()}
      themePreference={themePreference}
      onSelectTheme={handleSelectTheme}
      locale={locale}
      onSelectLocale={handleSelectLocale}
      restartNotice={showRestartNotice ? copy.restartNotice : null}
      accountingLabels={accountingLabels}
      orgSwitchDialogOpen={orgSwitchDialogOpen}
      orgSwitchWarning={orgSwitchWarning}
      onOrgSwitchConfirm={handleOrgSwitchConfirm}
      onOrgSwitchCancel={handleOrgSwitchCancel}
      signOutDialogOpen={signOutDialogOpen}
      signOutWarning={signOutWarning}
      onSignOutPress={() => void handleSignOutPress()}
      onSignOutConfirm={handleSignOutConfirm}
      onSignOutCancel={handleSignOutCancel}
      onOpenModule={handleOpenModule}
    />
  );
}

export default MoreScreen;
