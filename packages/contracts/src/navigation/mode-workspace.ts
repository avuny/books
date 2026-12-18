import { z } from "@avuny/zod"

import type { ModeLayout } from "../modes/constants.js"

/**
 * The per-mode workspace response (Business Applications P5, #736).
 *
 * One response answers, for the calling member in the calling organization: which modes are
 * available, which one is selected, what sits in that mode, and which widgets it shows. Web and
 * mobile both read it, so it is a tenant API contract rather than a screen's own shape.
 *
 * Three rules the resolver below is built around, from the issue's acceptance criteria:
 *
 * - A mode the member cannot access is not listed, and is never the selected mode. A client-supplied
 *   mode is a request, not an authority: if it is not available the response falls back to the
 *   primary application's default mode and says so.
 * - A destination or widget survives only if the catalog still declares it, the organization's
 *   entitlement covers it and the member's permissions allow it. The application assignment never
 *   authorizes anything on its own.
 * - The response carries no data. Widget ids are listed here; every widget endpoint authorizes its
 *   own read, so a guessed id in this response buys nothing.
 */

export const WorkspaceDestinationSchema = z.object({
  /** Canonical business route key, independent of any mode id. */
  key: z.string(),
  label: z.string(),
  icon: z.string(),
  route: z.string(),
  /** Permission keys the member was checked against, kept for the client's lock state. */
  /** OR semantics, as the catalog declares them: holding any one opens the page. */
  permissionKeys: z.array(z.string()),
  /**
   * Present when the destination is shown as a signpost the plan does not include, mirroring the
   * navigation resolver's locked state: the module is locked and the catalog asks to show it
   * locked, so the member sees the suite exists. A locked destination opens nothing.
   */
  locked: z
    .object({
      module: z.string(),
      /** Cheapest public plan including the module, for the upgrade prompt. */
      plan: z.string().optional(),
    })
    .optional(),
})

export const WorkspaceSectionSchema = z.object({
  key: z.string(),
  label: z.string(),
  icon: z.string(),
  destinations: z.array(WorkspaceDestinationSchema),
})

/**
 * The catalog's own access rule, carried through rather than flattened: `all` needs every key,
 * `any` needs one, and `extra` keys are optional — the handler shows only the parts the caller
 * may see, exactly as the widget data endpoint reads them (dashboard SPEC composite rule).
 */
export const WorkspaceWidgetAccessSchema = z.object({
  mode: z.enum(["all", "any"]),
  keys: z.array(z.string()),
  extra: z.array(z.string()).optional(),
})

export const WorkspaceWidgetSchema = z.object({
  /** Code-owned widget key from the catalog. */
  key: z.string(),
  /** Catalog label in the request locale, so clients never render the raw key. */
  label: z.string(),
  description: z.string(),
  /** Assigned layout size, validated against the catalog's supported sizes. */
  size: z.enum(["kpi", "wide", "half", "third"]),
  handler: z.string(),
  /** Position within the mode's layout, ascending. */
  position: z.number().int().nonnegative(),
  /** What the widget's data endpoint re-checks; the layout never authorizes a read. */
  access: WorkspaceWidgetAccessSchema,
})

export const WorkspaceModeSchema = z.object({
  modeId: z.string(),
  label: z.string(),
  icon: z.string(),
  /** Stored mode layout (`standard` or `pos`), as the version configures it. */
  layout: z.string(),
  applicationKey: z.string(),
  /** The published application version this mode came from. */
  versionId: z.string(),
  isDefault: z.boolean(),
  sections: z.array(WorkspaceSectionSchema),
})

/** One assigned application and the published version it is pinned to (SPEC section 11). */
export const WorkspaceApplicationSchema = z.object({
  applicationKey: z.string(),
  label: z.string(),
  icon: z.string(),
  versionId: z.string(),
  /** Published version number; null only if the pin somehow names an unpublished version. */
  versionNumber: z.number().int().nullable(),
  /** Catalog snapshot the pinned version was published against. */
  catalogSnapshotVersion: z.string().nullable(),
  isPrimary: z.boolean(),
})

export const ModeWorkspaceResponseSchema = z.object({
  orgId: z.string(),
  /** Every assigned application, even one whose modes all filter out for this member. */
  applications: z.array(WorkspaceApplicationSchema),
  /** Global destinations (overview, settings, ...), permission-filtered like any destination. */
  globals: z.array(WorkspaceDestinationSchema),
  selectedModeId: z.string(),
  /** True when the requested mode was not available and the default was used instead. */
  fallbackApplied: z.boolean(),
  availableModes: z.array(WorkspaceModeSchema),
  widgets: z.array(WorkspaceWidgetSchema),
  /** Entitlement snapshot version this response was resolved against. */
  version: z.number().int().nonnegative(),
})

export type WorkspaceDestination = z.infer<typeof WorkspaceDestinationSchema>
export type WorkspaceSection = z.infer<typeof WorkspaceSectionSchema>
export type WorkspaceWidget = z.infer<typeof WorkspaceWidgetSchema>
export type WorkspaceMode = z.infer<typeof WorkspaceModeSchema>
export type WorkspaceApplication = z.infer<typeof WorkspaceApplicationSchema>
export type ModeWorkspaceResponse = z.infer<typeof ModeWorkspaceResponseSchema>

/** What one assigned application contributes, as the service read it from the published version. */
export interface AssignedApplicationInput {
  applicationKey: string
  label?: string
  icon?: string
  versionId: string
  versionNumber?: number | null
  catalogSnapshotVersion?: string | null
  /** True for the primary application, whose default mode is the fallback. */
  isPrimary: boolean
  modes: {
    /** The stable mode key (`inventory`, `sales`, ...), never the row id: grants name keys. */
    modeId: string
    label: string
    icon?: string
    /**
     * The mode layout as the version configures it, or the catalog layout when the caller could
     * name only that (#736 DTO completeness; #622 slice 4). A `pos`-layout mode is a register,
     * not a landing place: fallback selection never lands in it while another mode is available,
     * however it was composed. Absent means the caller could not name a layout; the well-known
     * `pos` mode id is still treated as a register by identity.
     */
    layout?: ModeLayout
    isDefault: boolean
    /** Stored display order within the application version. */
    sortOrder: number
    sections: {
      key: string
      label: string
      icon?: string
      destinations: {
        key: string
        label: string
        icon?: string
        route: string
        permissionKeys: string[]
        /** False when the code-owned catalog no longer declares this destination. */
        catalogReady: boolean
        /** False when the organization's entitlement does not cover it. */
        entitled: boolean
        /** Set when unentitled only because the module is locked and shown locked. */
        locked?: { module: string; plan?: string }
      }[]
    }[]
    widgets: {
      key: string
      label: string
      description: string
      size: "kpi" | "wide" | "half" | "third"
      handler: string
      position: number
      access: { mode: "all" | "any"; keys: string[]; extra?: string[] }
      catalogReady: boolean
      entitled: boolean
    }[]
  }[]
}

export interface ModeWorkspaceInput {
  orgId: string
  applications: AssignedApplicationInput[]
  /** Global destinations, pre-filtered for catalog readiness by the caller. */
  globals?: {
    key: string
    label: string
    icon?: string
    route: string
    permissionKeys: string[]
    catalogReady: boolean
    entitled: boolean
  }[]
  /** The mode the client asked for, if any. A request, never an authority. */
  requestedModeId?: string
  version: number
  hasPermission: (key: string) => boolean
}

const destinationVisible = (
  destination: AssignedApplicationInput["modes"][number]["sections"][number]["destinations"][number],
  hasPermission: (key: string) => boolean
) =>
  destination.catalogReady &&
  // Entitled, or shown locked as a signpost the plan does not include. Either way the member's
  // permission is still checked below: a locked destination is never an unauthorized one.
  (destination.entitled || destination.locked !== undefined) &&
  // The catalog declares page-opening keys with OR semantics: any one of them opens the page. A
  // destination that declares none opens nothing. An empty list must not read as "everyone may",
  // because a catalog entry that forgets its keys would then be visible to every member.
  destination.permissionKeys.length > 0 &&
  destination.permissionKeys.some((key) => hasPermission(key))

const widgetVisible = (
  widget: AssignedApplicationInput["modes"][number]["widgets"][number],
  hasPermission: (key: string) => boolean
) => {
  if (!widget.catalogReady || !widget.entitled) return false
  const { mode, keys } = widget.access
  // `extra` keys never gate visibility: they name optional parts the handler omits for callers
  // without them, the same reading the data endpoint applies.
  if (keys.length === 0) return true
  return mode === "all" ? keys.every((key) => hasPermission(key)) : keys.some((key) => hasPermission(key))
}

/**
 * Resolve the workspace for one member. Pure: the caller has already read the assignments and
 * evaluated every permission, so the same inputs always produce the same response.
 */
export function resolveModeWorkspace(input: ModeWorkspaceInput): ModeWorkspaceResponse {
  const { hasPermission } = input

  const availableModes: WorkspaceMode[] = []
  const widgetsByMode = new Map<string, WorkspaceWidget[]>()
  const seenModes = new Set<string>()
  // Modes fallback selection must never land in (#622 slice 4): a point-of-sale register is
  // entered explicitly or not at all, mirroring the role service's never-inferred POS rule. The
  // The layout also travels on the response (#736); the fallback rule itself is the resolver's.
  const neverFallbackModes = new Set<string>()

  // Deterministic union, the same rule the organization mode catalog resolves by: the primary
  // application first, then application key; within an application the default mode first, then
  // stored order, then mode key. Row arrival order must never decide the response, and a mode two
  // applications both carry is offered once, from the first application in that order.
  const applications = [...input.applications].sort((a, b) =>
    a.isPrimary !== b.isPrimary
      ? a.isPrimary
        ? -1
        : 1
      : a.applicationKey.localeCompare(b.applicationKey)
  )

  for (const application of applications)
    for (const mode of [...application.modes].sort(
      (a, b) =>
        Number(b.isDefault) - Number(a.isDefault) ||
        a.sortOrder - b.sortOrder ||
        a.modeId.localeCompare(b.modeId)
    )) {
      if (seenModes.has(mode.modeId)) continue
      // A mode is offered only if the member may access it and something inside it survives the
      // catalog, entitlement and permission filters. An empty mode is not a mode.
      if (!hasPermission("access:mode#" + mode.modeId)) continue

      const sections: WorkspaceSection[] = []
      const seenDestinations = new Set<string>()
      for (const section of mode.sections) {
        const destinations = section.destinations
          .filter((destination) => destinationVisible(destination, hasPermission))
          // The same destination composed into two sections (or two applications' versions of
          // this mode) is one destination; the first placement wins.
          .filter((destination) => {
            if (seenDestinations.has(destination.key)) return false
            seenDestinations.add(destination.key)
            return true
          })
          .map(({ key, label, icon, route, permissionKeys, locked }) => ({
            key,
            label,
            icon: icon ?? "",
            route,
            permissionKeys,
            ...(locked ? { locked } : {}),
          }))
        if (destinations.length > 0) sections.push({ key: section.key, label: section.label, icon: section.icon ?? "", destinations })
      }
      if (sections.length === 0) continue
      seenModes.add(mode.modeId)
      if (mode.layout === "pos" || mode.modeId === "pos")
        neverFallbackModes.add(mode.modeId)

      availableModes.push({
        modeId: mode.modeId,
        label: mode.label,
        icon: mode.icon ?? "",
        layout: mode.layout ?? "standard",
        applicationKey: application.applicationKey,
        versionId: application.versionId,
        isDefault: mode.isDefault,
        sections,
      })
      widgetsByMode.set(
        mode.modeId,
        mode.widgets
          .filter((widget) => widgetVisible(widget, hasPermission))
          .map(({ key, label, description, size, handler, position, access }) => ({
            key,
            label,
            description,
            size,
            handler,
            position,
            access,
          }))
          .sort((a, b) => a.position - b.position)
      )
    }

  const requested = input.requestedModeId
    ? availableModes.find((mode) => mode.modeId === input.requestedModeId)
    : undefined
  const primaryDefault = availableModes.find(
    (mode) =>
      mode.isDefault &&
      applications.some(
        (application) => application.isPrimary && application.applicationKey === mode.applicationKey
      )
  )
  // Never fall back into POS (#622 slice 4): an explicit request for the register is honoured,
  // but a stale saved mode, a POS primary default, or POS merely sorting first must not drop a
  // member into the register while any other mode is available. A POS-only organization is the
  // one exception — bricking it into an empty workspace helps nobody — and is named as an open
  // board call in the slice-4 PR for avuny to rule on.
  const fallbackCandidate = primaryDefault ?? availableModes[0]
  const divertedFromPos =
    fallbackCandidate !== undefined &&
    neverFallbackModes.has(fallbackCandidate.modeId) &&
    availableModes.some((mode) => !neverFallbackModes.has(mode.modeId))
  const fallbackSelection = divertedFromPos
    ? availableModes.find((mode) => !neverFallbackModes.has(mode.modeId))
    : fallbackCandidate
  const selected = requested ?? fallbackSelection

  // A fallback happened when the caller asked for a mode and did not get it, or asked for none
  // and the primary application's default was not available, so another mode was selected in its
  // place. Either way the client is not looking at the mode it expected, and the response says so.
  // Diverting away from a POS default/first mode is a fallback in the same sense.
  const primaryDefaultDeclared = applications.some(
    (application) => application.isPrimary && application.modes.some((mode) => mode.isDefault)
  )
  const fallbackApplied =
    (Boolean(input.requestedModeId) && requested === undefined) ||
    (!input.requestedModeId && primaryDefaultDeclared && primaryDefault === undefined && selected !== undefined) ||
    (requested === undefined && divertedFromPos)

  return {
    orgId: input.orgId,
    applications: applications.map((application) => ({
      applicationKey: application.applicationKey,
      label: application.label ?? application.applicationKey,
      icon: application.icon ?? "",
      versionId: application.versionId,
      versionNumber: application.versionNumber ?? null,
      catalogSnapshotVersion: application.catalogSnapshotVersion ?? null,
      isPrimary: application.isPrimary,
    })),
    globals: (input.globals ?? [])
      .filter((destination) => destinationVisible(destination, hasPermission))
      .map(({ key, label, icon, route, permissionKeys }) => ({
        key,
        label,
        icon: icon ?? "",
        route,
        permissionKeys,
      })),
    selectedModeId: selected ? selected.modeId : "",
    fallbackApplied,
    availableModes,
    widgets: selected ? widgetsByMode.get(selected.modeId) ?? [] : [],
    version: input.version,
  }
}
