/**
 * More view — pure. Every string arrives already translated in `copy`;
 * every action arrives as a callback. No hooks, no `t()`, no API calls,
 * no navigation. The container (`more-screen.tsx`) owns all data.
 *
 * Layout: organisation switcher, grouped module launcher (server
 * sections only, filtered to rows with a real destination by
 * `./lib/launcher.ts`), Settings (theme / language / sign-out), sync status.
 * Rows that open a module call `onOpenModule(moduleKey)`; the route
 * decides the destination — every rendered row has one.
 */
import { Text, View } from 'react-native';
import type { MyOrganizationDto } from '@avuny/contracts/organization-user';
import {
  AppHeader,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  ListRow,
  LoadingSkeleton,
  Screen,
  SectionHeader,
  Selector,
  type SelectorOption,
} from '../../design-system';
import { SyncStatusView } from '../sync/sync-status-view';
import type {
  Locale,
  MoreCopy,
  MoreModuleKey,
  MoreSection,
  ThemePreference,
} from './types';

export interface MoreViewProps {
  copy: MoreCopy;
  /** Real orgs from `GET /organization-users/me/organizations`. */
  organizations: readonly MyOrganizationDto[];
  selectedOrgId: string | null;
  onSelectOrg: (orgId: string) => void;
  orgsLoading: boolean;
  orgsError: boolean;
  onRetryOrgs: () => void;
  /** Grouped sidebar sections (already filtered by the server). */
  sections: readonly MoreSection[];
  sidebarLoading: boolean;
  sidebarError: boolean;
  onRetrySidebar: () => void;
  themePreference: ThemePreference;
  onSelectTheme: (preference: ThemePreference) => void;
  locale: Locale;
  onSelectLocale: (locale: Locale) => void;
  /** Restart notice text, or null when the current locale needs no
   * restart (shown under the language selector). */
  restartNotice: string | null;
  /** Real local outbox counts, or null while loading. */
  syncCounts: { pendingCount: number; failedCount: number } | null;
  syncCountsError: boolean;
  onRetrySyncCounts: () => void;
  /** Org-switch warning dialog: shown when the outbox has pending writes. */
  orgSwitchDialogOpen: boolean;
  /** The `getOrgSwitchWarning()` message; empty when there is no warning. */
  orgSwitchWarning: string | null;
  onOrgSwitchConfirm: () => void;
  onOrgSwitchCancel: () => void;
  /** Sign-out warning dialog: shown when the outbox has pending writes. */
  signOutDialogOpen: boolean;
  /** The `getSignOutWarning()` message; empty when there is no warning. */
  signOutWarning: string | null;
  onSignOutPress: () => void;
  onSignOutConfirm: () => void;
  onSignOutCancel: () => void;
  onOpenModule: (moduleKey: MoreModuleKey) => void;
}

function LoadingRows() {
  return (
    <Card>
      <LoadingSkeleton className="h-5 w-1/2" />
      <LoadingSkeleton className="mt-3 h-5 w-2/3" />
      <LoadingSkeleton className="mt-3 h-5 w-1/3" />
    </Card>
  );
}

export function MoreView({
  copy,
  organizations,
  selectedOrgId,
  onSelectOrg,
  orgsLoading,
  orgsError,
  onRetryOrgs,
  sections,
  sidebarLoading,
  sidebarError,
  onRetrySidebar,
  themePreference,
  onSelectTheme,
  locale,
  onSelectLocale,
  restartNotice,
  syncCounts,
  syncCountsError,
  onRetrySyncCounts,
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
}: MoreViewProps) {
  const currentOrg =
    organizations.find((org) => org.orgId === selectedOrgId) ?? null;

  const orgOptions: SelectorOption[] = organizations.map((org) => ({
    value: org.orgId,
    label: org.name,
  }));
  const themeOptions: SelectorOption[] = [
    { value: 'light', label: copy.themeLight },
    { value: 'dark', label: copy.themeDark },
    { value: 'system', label: copy.themeSystem },
  ];
  const languageOptions: SelectorOption[] = [
    { value: 'en', label: copy.languageEnglish },
    { value: 'ar', label: copy.languageArabic },
  ];

  if (orgsLoading) {
    return (
      <Screen header={<AppHeader title={copy.title} />}>
        <View className="gap-4" aria-busy>
          <LoadingRows />
          <LoadingRows />
        </View>
      </Screen>
    );
  }

  if (orgsError) {
    return (
      <Screen header={<AppHeader title={copy.title} />}>
        <ErrorState
          message={copy.organizationsErrorMessage}
          retryLabel={copy.retryLabel}
          onRetry={onRetryOrgs}
        />
      </Screen>
    );
  }

  if (organizations.length === 0) {
    return (
      <Screen header={<AppHeader title={copy.title} />}>
        <EmptyState
          title={copy.noOrganizationTitle}
          description={copy.noOrganizationDescription}
        />
      </Screen>
    );
  }

  return (
    <Screen
      header={
        <AppHeader title={copy.title} subtitle={currentOrg?.name ?? undefined} />
      }
    >
      <View className="gap-4">
        <Card>
          <Selector
            label={copy.organizationLabel}
            title={copy.organizationTitle}
            placeholder={copy.organizationPlaceholder}
            options={orgOptions}
            value={selectedOrgId}
            onSelect={onSelectOrg}
          />
        </Card>

        {sidebarLoading ? (
          <LoadingRows />
        ) : sidebarError ? (
          <ErrorState
            message={copy.modulesErrorMessage}
            retryLabel={copy.retryLabel}
            onRetry={onRetrySidebar}
          />
        ) : sections.length === 0 ? (
          <EmptyState
            title={copy.modulesEmptyTitle}
            description={copy.modulesEmptyDescription}
          />
        ) : (
          sections.map((section) => (
            <View key={section.id} className="gap-2">
              <SectionHeader title={copy.sections[section.id]} />
              <Card>
                {section.modules.map((module) => (
                  <ListRow
                    key={module.key}
                    title={module.label}
                    onPress={() => onOpenModule(module.key)}
                  />
                ))}
              </Card>
            </View>
          ))
        )}

        <View className="gap-2">
          <SectionHeader title={copy.settingsTitle} />
          <Card>
            <View className="gap-4">
              <Selector
                label={copy.themeLabel}
                title={copy.themeTitle}
                placeholder={copy.themeSystem}
                options={themeOptions}
                value={themePreference}
                onSelect={(value) => {
                  if (
                    value === 'light' ||
                    value === 'dark' ||
                    value === 'system'
                  ) {
                    onSelectTheme(value);
                  }
                }}
              />
              <Selector
                label={copy.languageLabel}
                title={copy.languageTitle}
                placeholder={copy.languageEnglish}
                options={languageOptions}
                value={locale}
                onSelect={(value) => {
                  if (value === 'en' || value === 'ar') {
                    onSelectLocale(value);
                  }
                }}
              />
              {restartNotice ? (
                <Text className="text-sm text-warning">{restartNotice}</Text>
              ) : null}
            </View>
          </Card>
          <Card>
            <ListRow
              title={copy.signOutLabel}
              onPress={onSignOutPress}
              showChevron={false}
            />
          </Card>
        </View>

        <View className="gap-2">
          <SectionHeader title={copy.syncTitle} />
          {syncCounts ? (
            <SyncStatusView
              pendingCount={syncCounts.pendingCount}
              failedCount={syncCounts.failedCount}
              lastSyncedAt={null}
              onRetry={onRetrySyncCounts}
            />
          ) : syncCountsError ? (
            <Card>
              <ListRow
                title={copy.syncTitle}
                subtitle={copy.syncUnavailable}
                onPress={onRetrySyncCounts}
                showChevron={false}
              />
            </Card>
          ) : (
            <LoadingSkeleton className="h-20 w-full" />
          )}
        </View>
      </View>

      <Dialog
        visible={orgSwitchDialogOpen}
        title={copy.orgSwitchTitle}
        description={orgSwitchWarning ?? ''}
        confirmLabel={copy.orgSwitchConfirmLabel}
        cancelLabel={copy.cancelLabel}
        onConfirm={onOrgSwitchConfirm}
        onCancel={onOrgSwitchCancel}
        destructive
      />

      <Dialog
        visible={signOutDialogOpen}
        title={copy.signOutLabel}
        description={signOutWarning ?? ''}
        confirmLabel={copy.signOutLabel}
        cancelLabel={copy.cancelLabel}
        onConfirm={onSignOutConfirm}
        onCancel={onSignOutCancel}
        destructive
      />
    </Screen>
  );
}
