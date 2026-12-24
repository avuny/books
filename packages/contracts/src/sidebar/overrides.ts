import { z } from "@avuny/zod"
import { SIDEBAR_TREE } from "./constants.js"
import { resolveSidebarLocale } from "./labels.js"
import type { SidebarDto } from "./schemas.js"
import { TranslationWriteMapSchema } from "../translations/schemas.js"

/**
 * Sidebar overrides (A3-02, PLATFORM-ADMIN-SPEC section 6). Stored data edited in the platform
 * admin app. Resolution order for a label, icon or position is: override, else registry.
 *
 * An override can only change presentation: label, icon, order and a hidden flag. It is applied
 * to items the permission gate already let through, so it can never add or remove a permission
 * (PA-R15). Hidden removes a link from the sidebar only; the user keeps the permission.
 */
export const SIDEBAR_OVERRIDE_LABEL_MAX = 80

export const SidebarOverrideKind = z.enum(["heading", "option"])
export type SidebarOverrideKind = z.infer<typeof SidebarOverrideKind>

export const SidebarOverrideSchema = z.object({
  kind: SidebarOverrideKind,
  name: z.string().min(1),
  labelEn: z.string().trim().min(1).max(SIDEBAR_OVERRIDE_LABEL_MAX).nullable(),
  labelAr: z.string().trim().min(1).max(SIDEBAR_OVERRIDE_LABEL_MAX).nullable(),
  /**
   * Translation map (#2073 dual-write): non-English locales; `en` in a write map
   * means the English base. Optional on the wire; stored maps never carry `en`.
   * An absent key inherits the registry label for that locale.
   */
  labelTranslations: TranslationWriteMapSchema.optional(),
  icon: z.string().trim().min(1).max(60).nullable(),
  /** Position key. Registry items sit at 10, 20, 30 ... so an override can slot between. */
  sortOrder: z.number().int().min(0).max(100000).nullable(),
  hidden: z.boolean().nullable(),
  /**
   * Options only: show the option under this other heading (a registry heading name). Display
   * only, like every override. If the user has no access to that heading's group nothing else
   * changes: the option moves into it when the heading is in their sidebar, and stays where it
   * is otherwise.
   */
  groupName: z.string().min(1).nullable().optional(),
})
export type SidebarOverride = z.infer<typeof SidebarOverrideSchema>

/** Keys the registry knows, per kind. Overrides for anything else are rejected or ignored. */
export const SIDEBAR_HEADING_NAMES: readonly string[] = SIDEBAR_TREE.map(
  (h) => h.name
)
export const SIDEBAR_OPTION_NAMES: readonly string[] = SIDEBAR_TREE.flatMap(
  (h) => h.options.map((o) => o.name)
)

/** A group move is valid only for an option and only to a heading the registry has. */
export function isValidGroupMove(o: {
  kind: SidebarOverrideKind
  groupName?: string | null
}): boolean {
  if (o.groupName == null) return true
  return o.kind === "option" && SIDEBAR_HEADING_NAMES.includes(o.groupName)
}

export function isKnownSidebarKey(
  kind: SidebarOverrideKind,
  name: string
): boolean {
  return (
    kind === "heading" ? SIDEBAR_HEADING_NAMES : SIDEBAR_OPTION_NAMES
  ).includes(name)
}

const headingIndex = new Map(SIDEBAR_TREE.map((h, i) => [h.name as string, i]))
const optionIndex = new Map(
  SIDEBAR_TREE.flatMap((h) => h.options).map((o, i) => [o.name as string, i])
)

// Per-locale inherit (#2073): map first, then legacy column, then (at the call
// site) the registry label. Absent Arabic inherits registry Arabic, never English.
const labelFor = (o: SidebarOverride, lang?: string | null): string | null =>
  resolveSidebarLocale(lang) === "ar"
    ? (o.labelTranslations?.ar ?? o.labelAr)
    : o.labelEn

/** Apply overrides to a sidebar the permission gate has already filtered. Pure. */
export function applySidebarOverrides(
  items: SidebarDto,
  overrides: readonly SidebarOverride[],
  lang?: string | null
): SidebarDto {
  if (overrides.length === 0) return items
  const byKey = new Map(
    overrides.map((o) => [`${o.kind}:${o.name}`, o] as const)
  )
  const rank = (
    kind: SidebarOverrideKind,
    name: string,
    registry: Map<string, number>
  ) =>
    byKey.get(`${kind}:${name}`)?.sortOrder ??
    ((registry.get(name) ?? 0) + 1) * 10

  // Group moves: an option leaves its heading only when the target heading is in this sidebar.
  const present = new Set<string>(items.map((h) => h.name))
  const target = (optionName: string, home: string) => {
    const g = byKey.get(`option:${optionName}`)?.groupName
    return g && present.has(g) ? g : home
  }
  const regrouped = items.map((h) => ({
    ...h,
    options: [
      ...h.options.filter((o) => target(o.name, h.name) === h.name),
      ...items
        .filter((other) => other.name !== h.name)
        .flatMap((other) =>
          other.options.filter((o) => target(o.name, other.name) === h.name)
        ),
    ],
  }))

  return regrouped
    .filter((h) => byKey.get(`heading:${h.name}`)?.hidden !== true)
    .map((h) => {
      const ho = byKey.get(`heading:${h.name}`)
      const options = h.options
        .filter((o) => byKey.get(`option:${o.name}`)?.hidden !== true)
        .map((o) => {
          const oo = byKey.get(`option:${o.name}`)
          return oo
            ? {
                ...o,
                label: labelFor(oo, lang) ?? o.label,
                icon: oo.icon ?? o.icon,
              }
            : o
        })
        .sort(
          (a, b) =>
            rank("option", a.name, optionIndex) -
            rank("option", b.name, optionIndex)
        )
      return {
        ...h,
        label: (ho && labelFor(ho, lang)) ?? h.label,
        icon: ho?.icon ?? h.icon,
        options,
      }
    })
    .filter((h) => h.options.length > 0)
    .sort(
      (a, b) =>
        rank("heading", a.name, headingIndex) -
        rank("heading", b.name, headingIndex)
    )
}
