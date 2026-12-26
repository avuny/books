import { z } from "@avuny/zod"
import { MODULES, type ModuleSpec } from "../modules/registry.js"
import type { PlatformRegistryView } from "./plans.js"
import { TranslationWriteMapSchema } from "../translations/schemas.js"

/**
 * Module display-name and description overrides (A3-02 follow-up, PLATFORM-ADMIN-SPEC 6).
 *
 * The registry in code stays the source of truth for what a module is, which actions it has and
 * which permission it maps to. What the platform admin may change is how a module is presented:
 * its display name and its description, in English and Arabic. Everything else stays off limits.
 *
 * Stored as data, never touched by the seed. Removing an override restores the registry value
 * (PAC8). An override can never add, remove or re-key a module or an action, and it can never
 * grant a permission (PA-R15).
 */

/** Every module key the registry has. Only these can carry an override. */
export const MODULE_OVERRIDE_KEYS: readonly string[] = Object.keys(MODULES)

export function isKnownModuleKey(key: string): boolean {
  return MODULE_OVERRIDE_KEYS.includes(key)
}

export const MODULE_OVERRIDE_NAME_MAX = 80
export const MODULE_OVERRIDE_DESCRIPTION_MAX = 240

export const ModuleOverrideSchema = z.object({
  /** Registry module key. */
  module: z.string().min(1),
  nameEn: z.string().trim().min(1).max(MODULE_OVERRIDE_NAME_MAX).nullable(),
  nameAr: z.string().trim().min(1).max(MODULE_OVERRIDE_NAME_MAX).nullable(),
  /** Null falls back to the registry value, which is empty for descriptions. */
  descriptionEn: z.string().trim().max(MODULE_OVERRIDE_DESCRIPTION_MAX).nullable(),
  descriptionAr: z.string().trim().max(MODULE_OVERRIDE_DESCRIPTION_MAX).nullable(),
  /**
   * Translation maps (#2073 dual-write): non-English locales; `en` in a write map
   * means the English base. Optional on the wire for older clients; the platform
   * service always emits the stored map. An absent key inherits the registry value
   * for that locale — never the English override.
   */
  nameTranslations: TranslationWriteMapSchema.optional(),
  descriptionTranslations: TranslationWriteMapSchema.optional(),
})
export type ModuleOverride = z.infer<typeof ModuleOverrideSchema>

export const PlatformModuleOverrideErrorCode = {
  /** The key is not a module in the registry. */
  UNKNOWN_MODULE: "UNKNOWN_MODULE",
  OVERRIDE_NOT_FOUND: "OVERRIDE_NOT_FOUND",
} as const
export type PlatformModuleOverrideErrorCode =
  (typeof PlatformModuleOverrideErrorCode)[keyof typeof PlatformModuleOverrideErrorCode]

export const PlatformModuleOverrideItemSchema = ModuleOverrideSchema.extend({
  /** The registry no longer has this module; the view ignores the row. */
  stale: z.boolean(),
  updatedAt: z.string(),
  updatedBy: z.string().nullable(),
})
export type PlatformModuleOverrideItem = z.infer<
  typeof PlatformModuleOverrideItemSchema
>

export const PlatformModuleOverridesSchema = z.object({
  overrides: z.array(PlatformModuleOverrideItemSchema),
})
export type PlatformModuleOverrides = z.infer<
  typeof PlatformModuleOverridesSchema
>

export const PlatformModuleOverrideParamsSchema = z.object({
  module: z.string().min(1),
})

/**
 * What the registry says a module is called when no override exists. A module with a sidebar entry
 * borrows its sidebar label; one without gets its key made readable, because the registry has no
 * separate display name to fall back to. Descriptions start empty: the registry has none.
 */
export function registryModulePresentation(key: string): {
  name: { en: string; ar: string }
  description: { en: string; ar: string }
} {
  const spec = (MODULES as Record<string, ModuleSpec | undefined>)[key]
  const label = spec?.sidebar?.label
  const readable = key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())
  return {
    name: label
      ? { en: label.en, ar: label.ar }
      : { en: readable, ar: readable },
    description: { en: "", ar: "" },
  }
}

/**
 * Apply stored overrides to a registry view. Pure: the caller has already read the rows.
 * An override replaces each language on its own, so renaming only English leaves Arabic at the
 * registry value. Rows whose module the registry no longer has are ignored here and listed as
 * stale in the editor.
 */
export function applyModuleOverrides(
  view: PlatformRegistryView,
  overrides: readonly ModuleOverride[]
): PlatformRegistryView {
  if (overrides.length === 0) return view
  const byKey = new Map(overrides.map((o) => [o.module, o] as const))
  return {
    ...view,
    modules: view.modules.map((m) => {
      const o = byKey.get(m.key)
      if (!o) return m
      // Per-locale inherit (#2073): map first, then the legacy column, then the
      // registry value for that locale. An absent Arabic key inherits registry
      // Arabic — it never falls back to the English override.
      const nameAr = o.nameTranslations?.ar ?? o.nameAr
      const descriptionAr = o.descriptionTranslations?.ar ?? o.descriptionAr
      return {
        ...m,
        name: { en: o.nameEn ?? m.name.en, ar: nameAr ?? m.name.ar },
        description: {
          en: o.descriptionEn ?? m.description.en,
          ar: descriptionAr ?? m.description.ar,
        },
        overridden: {
          name: o.nameEn !== null || nameAr !== null,
          description: o.descriptionEn !== null || descriptionAr !== null,
        },
      }
    }),
  }
}
