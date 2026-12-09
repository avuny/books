/**
 * More screen types. Module rows come from the sidebar DTO (contracts) —
 * never redefined here. Copy is built by the container (`more-screen.tsx`)
 * and passed down; the view (`more-view.tsx`) never calls `t()` itself.
 */
import type { SidebarOptionName } from '@avuny/contracts/sidebar';

export type { SidebarOptionName } from '@avuny/contracts/sidebar';
export type { Locale } from '@avuny/i18n';
export type { ThemePreference } from '../../theme/use-theme';

/**
 * The brief's five launcher sections (§7). Order is the display order.
 * `peopleOperations` has no server sidebar group behind it today (the
 * registry has no HR / employees / attendance / payroll modules), so it
 * renders only if a future sidebar group maps to it — see
 * `./lib/grouping.ts`. It stays in the list so the section appears
 * automatically when the backend grows one.
 */
export type MoreSectionId =
  | 'business'
  | 'inventory'
  | 'finance'
  | 'peopleOperations'
  | 'administration';

/**
 * Accounting sub-screen keys. These are NOT sidebar option names —
 * there is no `accountingBanking` module in the registry. They exist
 * only as launcher-row keys for the three orphan accounting screens,
 * synthesised by `./lib/launcher.ts` under the `accounting` row.
 */
export type AccountingSubRowKey =
  | 'accountingBanking'
  | 'accountingJournalEntries'
  | 'accountingReports';

/** Every key a launcher row can carry. */
export type MoreModuleKey = SidebarOptionName | AccountingSubRowKey;

/** One sidebar option, shown as a launcher row. */
export interface MoreModuleRow {
  /** Launcher row key: a sidebar option name (registry module key,
   * e.g. `salesInvoice`), or one of the accounting sub-screen keys
   * below — the orphan accounting screens (banking, journal entries,
   * reports) have no sidebar option of their own, so the launcher
   * synthesises these rows when the `accounting` option is present
   * (see `./lib/launcher.ts`). */
  key: MoreModuleKey;
  /** Server-localised label from the sidebar response. */
  label: string;
  /** Web path from the registry (`/sales-invoices`); the route decides. */
  path: string;
  /** Icon key from the registry (lucide name on web); unused on mobile. */
  icon: string | null;
}

/** One non-empty launcher section: a heading plus its module rows. */
export interface MoreSection {
  id: MoreSectionId;
  modules: MoreModuleRow[];
}

/** All user-facing copy for the More screen, built by the container. */
export interface MoreCopy {
  title: string;
  organizationLabel: string;
  organizationTitle: string;
  organizationPlaceholder: string;
  /** Section titles, keyed by section id. */
  sections: Record<MoreSectionId, string>;
  modulesEmptyTitle: string;
  modulesEmptyDescription: string;
  modulesErrorMessage: string;
  noOrganizationTitle: string;
  noOrganizationDescription: string;
  organizationsErrorMessage: string;
  settingsTitle: string;
  themeLabel: string;
  themeTitle: string;
  themeLight: string;
  themeDark: string;
  themeSystem: string;
  languageLabel: string;
  languageTitle: string;
  languageEnglish: string;
  languageArabic: string;
  /** Shown under the language selector when the new locale flips the
   * layout direction: the strings switch at once, the layout needs a
   * restart (no reload API exists in the app). */
  restartNotice: string;
  syncTitle: string;
  syncUnavailable: string;
  signOutLabel: string;
  orgSwitchTitle: string;
  orgSwitchConfirmLabel: string;
  cancelLabel: string;
  retryLabel: string;
}

/** Props for the exported `MoreScreen` container. All optional: the route
 * decides where a module row goes (`onOpenModule`) and what signing out
 * does (`onSignOut`); the feature itself never navigates and owns no auth
 * session (see `more-screen.tsx`). */
export interface MoreScreenProps {
  /**
   * A launcher row was tapped. The route decides the destination.
   * Every row rendered has a destination (rows without one are
   * filtered out before rendering — see `./lib/launcher.ts`), so the
   * route maps every key; a key with no screen must not reach the
   * launcher. Called with the row key, never a path.
   */
  onOpenModule?: (moduleKey: MoreModuleKey) => void;
  /**
   * Sign-out was confirmed (after the pending-writes warning, if any).
   * The route performs it — clear the token and go to the auth stack.
   * No sign-out implementation exists in the app yet (auth is scaffold:
   * `useSession()` returns null), so until the route wires one this is a
   * no-op the user is never promised.
   */
  onSignOut?: () => void;
}
