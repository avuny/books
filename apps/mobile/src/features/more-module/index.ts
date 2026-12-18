/**
 * More screen — grouped module launcher driven by the real sidebar
 * endpoint (`GET /sidebar/{orgId}/sidebar`), plus organisation
 * switcher, theme / language settings, sync status and sign-out.
 *
 * The route (`src/app/(tabs)/more.tsx`, owned by the navigation-shell
 * agent) renders the default export. `MoreScreen` takes two optional
 * callbacks — `onOpenModule(moduleKey)` and `onSignOut()` — and never
 * navigates itself. See `more-screen.tsx` for the data contract.
 */
export { MoreScreen, default } from './more-screen';
export { MoreView, type MoreViewProps } from './more-view';
export {
  groupSidebar,
  MORE_SECTION_ORDER,
  SIDEBAR_HEADING_TO_MORE_SECTION,
} from './lib/grouping';
export {
  filterLauncherSections,
  MOBILE_MODULE_DESTINATIONS,
} from './lib/launcher';
export type {
  AccountingSubRowKey,
  Locale,
  MoreCopy,
  MoreModuleKey,
  MoreModuleRow,
  MoreScreenProps,
  MoreSection,
  MoreSectionId,
  SidebarOptionName,
  ThemePreference,
} from './types';
