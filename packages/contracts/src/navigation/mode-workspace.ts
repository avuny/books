import { z } from "@avuny/zod"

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
  route: z.string(),
  /** Permission keys the member was checked against, kept for the client's lock state. */
  /** OR semantics, as the catalog declares them: holding any one opens the page. */
  permissionKeys: z.array(z.string()),
})

export const WorkspaceSectionSchema = z.object({
  key: z.string(),
  label: z.string(),
  destinations: z.array(WorkspaceDestinationSchema),
})

/**
 * The catalog's own access rule, carried through rather than flattened: `all` needs every key,
 * `any` needs one, and `extra` is required in both cases.
 */
export const WorkspaceWidgetAccessSchema = z.object({
  mode: z.enum(["all", "any"]),
  keys: z.array(z.string()),
  extra: z.array(z.string()).optional(),
})

export const WorkspaceWidgetSchema = z.object({
  /** Code-owned widget key from the catalog. */
  key: z.string(),
  handler: z.string(),
  /** Position within the mode's layout, ascending. */
  position: z.number().int().nonnegative(),
  /** What the widget's data endpoint re-checks; the layout never authorizes a read. */
  access: WorkspaceWidgetAccessSchema,
})

export const WorkspaceModeSchema = z.object({
  modeId: z.string(),
  label: z.string(),
  applicationKey: z.string(),
  /** The published application version this mode came from. */
  versionId: z.string(),
  isDefault: z.boolean(),
  sections: z.array(WorkspaceSectionSchema),
})

export const ModeWorkspaceResponseSchema = z.object({
  orgId: z.string(),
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
export type ModeWorkspaceResponse = z.infer<typeof ModeWorkspaceResponseSchema>

/** What one assigned application contributes, as the service read it from the published version. */
export interface AssignedApplicationInput {
  applicationKey: string
  versionId: string
  /** True for the primary application, whose default mode is the fallback. */
  isPrimary: boolean
  modes: {
    modeId: string
    label: string
    isDefault: boolean
    sections: {
      key: string
      label: string
      destinations: {
        key: string
        label: string
        route: string
        permissionKeys: string[]
        /** False when the code-owned catalog no longer declares this destination. */
        catalogReady: boolean
        /** False when the organization's entitlement does not cover it. */
        entitled: boolean
      }[]
    }[]
    widgets: {
      key: string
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
  destination.entitled &&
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
  const { mode, keys, extra } = widget.access
  if (!(extra ?? []).every((key) => hasPermission(key))) return false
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

  for (const application of input.applications)
    for (const mode of application.modes) {
      // A mode is offered only if the member may access it and something inside it survives the
      // catalog, entitlement and permission filters. An empty mode is not a mode.
      if (!hasPermission("access:mode#" + mode.modeId)) continue

      const sections: WorkspaceSection[] = []
      for (const section of mode.sections) {
        const destinations = section.destinations
          .filter((destination) => destinationVisible(destination, hasPermission))
          .map(({ key, label, route, permissionKeys }) => ({ key, label, route, permissionKeys }))
        if (destinations.length > 0) sections.push({ key: section.key, label: section.label, destinations })
      }
      if (sections.length === 0) continue

      availableModes.push({
        modeId: mode.modeId,
        label: mode.label,
        applicationKey: application.applicationKey,
        versionId: application.versionId,
        isDefault: mode.isDefault,
        sections,
      })
      widgetsByMode.set(
        mode.modeId,
        mode.widgets
          .filter((widget) => widgetVisible(widget, hasPermission))
          .map(({ key, handler, position, access }) => ({ key, handler, position, access }))
          .sort((a, b) => a.position - b.position)
      )
    }

  const requested = input.requestedModeId
    ? availableModes.find((mode) => mode.modeId === input.requestedModeId)
    : undefined
  const primaryDefault = availableModes.find(
    (mode) =>
      mode.isDefault &&
      input.applications.some(
        (application) => application.isPrimary && application.applicationKey === mode.applicationKey
      )
  )
  const selected = requested ?? primaryDefault ?? availableModes[0]

  return {
    orgId: input.orgId,
    selectedModeId: selected ? selected.modeId : "",
    // A fallback only happened if the caller asked for a mode and did not get it.
    fallbackApplied: Boolean(input.requestedModeId) && requested === undefined,
    availableModes,
    widgets: selected ? widgetsByMode.get(selected.modeId) ?? [] : [],
    version: input.version,
  }
}
