import { LOCALES } from "../modules/index.js";
import { SIDEBAR_TREE } from "./constants.js";
export const SIDEBAR_LOCALES = LOCALES;
export const DEFAULT_SIDEBAR_LOCALE = "en";
/** Derived from the labels in the module registry; add a locale to LOCALES to get a new one. */
export const SIDEBAR_LABELS = Object.fromEntries(LOCALES.map((locale) => [
    locale,
    {
        headings: Object.fromEntries(SIDEBAR_TREE.map((h) => [h.name, h.label[locale]])),
        options: Object.fromEntries(SIDEBAR_TREE.flatMap((h) => h.options.map((o) => [o.name, o.label[locale]]))),
    },
]));
/** "ar-EG" -> "ar"; anything unknown falls back to English. */
export function resolveSidebarLocale(lang) {
    const base = lang?.toLowerCase().split("-")[0] ?? "";
    return SIDEBAR_LOCALES.includes(base)
        ? base
        : DEFAULT_SIDEBAR_LOCALE;
}
export function getSidebarLabels(lang) {
    return SIDEBAR_LABELS[resolveSidebarLocale(lang)];
}
