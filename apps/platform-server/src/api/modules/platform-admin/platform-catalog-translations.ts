import type { TranslationErrorCode } from "@avuny/contracts/translations"
import { planOverrideFieldWrite } from "../platform-registry/platform-override-translations.js"

/**
 * Dual-write plan for one catalog field (#2073 catalog sub-slice).
 *
 * Catalog fields (`app_types.name`, `business_applications.label` /
 * `description`) are NOT NULL in both languages, unlike the nullable override
 * fields, so this is the non-null variant of `planOverrideFieldWrite`: the
 * English base and the legacy Arabic value are always present, a supplied map
 * must agree with both (a disagreement is refused, never silently resolved),
 * a disabled locale is refused by the shared validation (422, nothing
 * written, stored map preserved), and whichever surface carries Arabic, both
 * the `*_ar` column and the `*_translations` map get it through the switch.
 */
export type CatalogFieldWrite =
  | {
      ok: true
      base: string
      legacyAr: string
      translations: Record<string, string>
    }
  | { ok: false; error: TranslationErrorCode; msg: string }

export function planCatalogFieldWrite(input: {
  base: string
  legacyAr: string
  map?: Record<string, string>
  /** Stored map on update: preserved when no map is sent, so a legacy-only
   * rename never drops a disabled locale's stored translation. */
  existing?: Record<string, string>
  maxLength: number
  field: string
}): CatalogFieldWrite {
  const planned = planOverrideFieldWrite(input)
  if (!planned.ok) return planned
  // Both inputs are non-null and the planner never nulls a present value, so
  // the planned base/Arabic are the catalog row's NOT NULL columns.
  const translations =
    input.map === undefined && input.existing
      ? { ...input.existing, ...planned.translations }
      : planned.translations
  return {
    ok: true,
    base: planned.base ?? input.base,
    legacyAr: planned.legacyAr ?? input.legacyAr,
    translations,
  }
}
