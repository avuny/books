import { MODULES, type ModuleKey } from "@avuny/contracts/modules"

import type { ApplicationLocale } from "./application-view"

/**
 * The registry's own label for a module key (#1435 review, observation 1).
 *
 * A section assigns module registry keys, and the registry already carries a bilingual label for
 * every module that has a sidebar home, so the screen reads "Sales orders" rather than
 * `sales_order`. A key the registry does not know, or a module with no sidebar entry, falls back to
 * the key itself: showing the raw key is honest, and inventing a label for it would not be.
 */
export const moduleLabel = (
  key: string,
  locale: ApplicationLocale
): string => {
  const spec = (
    MODULES as Record<
      string,
      { sidebar?: { label?: { en: string; ar: string } } } | undefined
    >
  )[key as ModuleKey]
  const label = spec?.sidebar?.label
  if (!label) return key
  const primary = locale === "ar" ? label.ar : label.en
  const fallback = locale === "ar" ? label.en : label.ar
  const trimmed = primary?.trim() ?? ""
  return trimmed.length > 0 ? trimmed : (fallback?.trim() || key)
}
