import { type Locale } from "../modules/index.js";
import type { SidebarHeadingType, SidebarOptionName } from "./constants.js";
export declare const SIDEBAR_LOCALES: readonly ["en", "ar"];
export type SidebarLocale = Locale;
export declare const DEFAULT_SIDEBAR_LOCALE: SidebarLocale;
export interface SidebarLabelSet {
    headings: Record<SidebarHeadingType, string>;
    options: Record<SidebarOptionName, string>;
}
/** Derived from the labels in the module registry; add a locale to LOCALES to get a new one. */
export declare const SIDEBAR_LABELS: Record<SidebarLocale, SidebarLabelSet>;
/** "ar-EG" -> "ar"; anything unknown falls back to English. */
export declare function resolveSidebarLocale(lang?: string | null): SidebarLocale;
export declare function getSidebarLabels(lang?: string | null): SidebarLabelSet;
//# sourceMappingURL=labels.d.ts.map