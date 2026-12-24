import { APP_MODULE_KEY_BY_DESTINATION } from "../app-catalog/catalog.js"
import { APP_MODES } from "../modes/registry.js"

import type { BaModeLayout } from "./business-applications.js"

/**
 * The composition General Business version 1 means (BA-D1, #1184, #734).
 *
 * It is derived from the code-owned catalog instead of a hand-typed list: every `ga` mode whose web
 * surface is ready, its sections in registry order, and the ready web destination in each section as
 * the assigned module (BA-D7). A destination that is not ready for web, or a mode that is not `ga`, is
 * not part of the default composition; the catalog and the resolver still decide availability at read
 * time.
 *
 * It lives here rather than in the tenant seed because two callers need the same answer and they are
 * in different applications: the tenant seed writes it as General Business version 1, and the platform
 * backfill has to be tested against the composition an editor would publish. One definition, so the
 * test cannot pass against a composition the seed would never write.
 */

/** One sidebar section of the seeded composition, with its modules in order. */
export interface GeneralBusinessSection {
  key: string
  labelEn: string
  labelAr: string
  /** Dual-write map (#2073): `label_en` is the base, `label_ar` stays written. */
  labelTranslations: Record<string, string>
  icon: string
  sortOrder: number
  moduleKeys: readonly string[]
}

/** One app mode of the seeded composition, with its sections in order. */
export interface GeneralBusinessMode {
  key: string
  labelEn: string
  labelAr: string
  /** Dual-write map (#2073); see `GeneralBusinessSection`. */
  labelTranslations: Record<string, string>
  icon: string
  sortOrder: number
  layout: BaModeLayout
  isDefault: boolean
  sections: readonly GeneralBusinessSection[]
}

export function deriveGeneralBusinessComposition(): GeneralBusinessMode[] {
  const modes = [...APP_MODES]
    .filter((mode) => mode.status === "ga" && mode.ready.web)
    .sort((a, b) => a.order - b.order)

  return modes.map((mode, modeIndex) => {
    const sections = mode.sections.flatMap((section, sectionIndex) => {
      const destinations = mode.destinations.filter(
        (destination) =>
          destination.section === section.id && destination.ready.web
      )
      // The catalog key is not the destination id (`inventory.items` ships as
      // `general.items`); the catalog owns that mapping, so join through it and
      // drop a destination the catalog does not ship.
      const moduleKeys = destinations
        .map((destination) => APP_MODULE_KEY_BY_DESTINATION[destination.id])
        .filter((key): key is string => Boolean(key))
      if (!moduleKeys.length) return []
      return [
        {
          key: section.id,
          labelEn: section.label.en,
          labelAr: section.label.ar,
          labelTranslations: { ar: section.label.ar },
          icon: destinations[0]!.icon,
          sortOrder: sectionIndex + 1,
          moduleKeys,
        },
      ]
    })

    return {
      key: mode.id,
      labelEn: mode.label.en,
      labelAr: mode.label.ar,
      labelTranslations: { ar: mode.label.ar },
      icon: mode.icon,
      sortOrder: mode.order,
      layout: mode.layout,
      isDefault: modeIndex === 0,
      sections,
    }
  })
}
