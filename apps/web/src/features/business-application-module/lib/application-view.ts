import type {
  AssignedBusinessApplication,
  BusinessApplicationAssignmentSource,
  BusinessApplicationMode,
  BusinessApplicationSection,
} from "@avuny/contracts/business-application"

/**
 * The label language the screen is rendering in (#1435).
 *
 * The composition carries both languages on every label, so the surface picks one here instead of
 * asking the server for a translated copy: the same answer serves an Arabic and an English reader.
 */
export type ApplicationLocale = "en" | "ar"

export interface SectionView {
  key: string
  label: string
  icon: string | null
  moduleKeys: string[]
}

export interface ModeView {
  key: string
  label: string
  icon: string | null
  sections: SectionView[]
}

export interface ApplicationView {
  applicationId: string
  applicationKey: string
  name: string
  versionNumber: number
  assignedAt: string
  source: BusinessApplicationAssignmentSource
  modes: ModeView[]
}

/** The reader's language first, the other one only when that label is empty. */
const pickLabel = (
  labelEn: string,
  labelAr: string,
  locale: ApplicationLocale
) => {
  const primary = locale === "ar" ? labelAr : labelEn
  const fallback = locale === "ar" ? labelEn : labelAr
  const trimmed = primary.trim()
  return trimmed.length > 0 ? trimmed : fallback.trim()
}

/** `sortOrder` is the editor's order; the key only breaks ties so the screen never reshuffles. */
const bySortOrderThenKey = <T extends { sortOrder: number; key: string }>(
  a: T,
  b: T
) => a.sortOrder - b.sortOrder || a.key.localeCompare(b.key)

export const toSectionView = (
  section: BusinessApplicationSection,
  locale: ApplicationLocale
): SectionView => ({
  key: section.key,
  label: pickLabel(section.labelEn, section.labelAr, locale),
  icon: section.icon,
  moduleKeys: [...section.moduleKeys],
})

export const toModeView = (
  mode: BusinessApplicationMode,
  locale: ApplicationLocale
): ModeView => ({
  key: mode.key,
  label: pickLabel(mode.labelEn, mode.labelAr, locale),
  icon: mode.icon,
  sections: [...mode.sections]
    .sort(bySortOrderThenKey)
    .map((section) => toSectionView(section, locale)),
})

/**
 * The assigned application as this screen shows it. Ordering is applied here rather than trusted
 * from the payload, so two readers of the same organization see the modes in the same order.
 */
export const toApplicationView = (
  application: AssignedBusinessApplication,
  locale: ApplicationLocale
): ApplicationView => ({
  applicationId: application.applicationId,
  applicationKey: application.applicationKey,
  name: pickLabel(
    application.applicationNameEn,
    application.applicationNameAr,
    locale
  ),
  versionNumber: application.versionNumber,
  assignedAt: application.assignedAt,
  source: application.source,
  modes: [...application.modes]
    .sort(bySortOrderThenKey)
    .map((mode) => toModeView(mode, locale)),
})
