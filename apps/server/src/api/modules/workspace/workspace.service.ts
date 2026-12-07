import { ok, type Result } from "@avuny/utils"
import { getEntitlementSnapshot } from "@avuny/entitlements"
import {
  resolveModeWorkspace,
  type ModeWorkspaceResponse,
  type ModuleState,
  type ProductModuleKey,
  type FeatureState,
} from "@avuny/contracts"
import { db } from "../../db.js"
import { permissionChecker, type PermissionChecker } from "../role/index.js"
import {
  createWorkspaceRepository,
  type WorkspaceRepository,
} from "./workspace.repository.js"
import { assembleAssignedApplications } from "./workspace.assemble.js"

// ---------- Ports ----------

export interface WorkspaceSubject {
  userId: string
  orgId: string
}

export interface WorkspacePermissionGate {
  check(subject: WorkspaceSubject, key: string, resourceId?: string): Promise<boolean>
}

export interface WorkspaceEntitlementSource {
  snapshot(orgId: string): Promise<{
    version: number
    modules: Partial<Record<ProductModuleKey, { state: ModuleState }>>
    featureStates?: Record<string, FeatureState>
  }>
}

/** Adapter over the role module's permission checker, the same one navigation and sidebar use. */
export function createPermissionCheckerWorkspaceGate(
  checker: PermissionChecker = permissionChecker
): WorkspacePermissionGate {
  return {
    check: ({ userId, orgId }, key, resourceId) =>
      checker.check({ userId, orgId }, key as never, { resourceId }),
  }
}

export const workspaceEntitlementSource: WorkspaceEntitlementSource = {
  snapshot: (orgId) => getEntitlementSnapshot(db, orgId),
}

// ---------- Service ----------

export interface GetWorkspaceInput {
  userId: string
  orgId: string
  lang: "en" | "ar"
  /** The mode the client asks for. A request, never an authority. */
  requestedModeId?: string
}

export interface WorkspaceServiceDeps {
  repository?: WorkspaceRepository
  gate?: WorkspacePermissionGate
  source?: WorkspaceEntitlementSource
}

/** Mode access is checked as a resource-scoped permission, the way navigation does it. */
const MODE_ACCESS_PREFIX = "access:mode#"

export function createWorkspaceService(deps: WorkspaceServiceDeps = {}) {
  const repository = deps.repository ?? createWorkspaceRepository({ db })
  const gate = deps.gate ?? createPermissionCheckerWorkspaceGate()
  const source = deps.source ?? workspaceEntitlementSource

  async function getForUser({
    userId,
    orgId,
    lang,
    requestedModeId,
  }: GetWorkspaceInput): Promise<Result<ModeWorkspaceResponse, never>> {
    const [rows, snapshot] = await Promise.all([
      repository.loadWorkspaceRows(orgId),
      source.snapshot(orgId),
    ])

    const applications = assembleAssignedApplications({
      ...rows,
      moduleStates: Object.fromEntries(
        Object.entries(snapshot.modules).map(([key, value]) => [key, value.state])
      ) as Partial<Record<ProductModuleKey, ModuleState>>,
      featureStates: snapshot.featureStates ?? {},
      lang,
    })

    // Pre-evaluate every permission the resolver can ask for, once each.
    const needed = new Set<string>()
    for (const application of applications)
      for (const mode of application.modes) {
        needed.add(MODE_ACCESS_PREFIX + mode.modeId)
        for (const section of mode.sections)
          for (const destination of section.destinations)
            for (const key of destination.permissionKeys) needed.add(key)
        for (const widget of mode.widgets) {
          for (const key of widget.access.keys) needed.add(key)
          for (const key of widget.access.extra ?? []) needed.add(key)
        }
      }

    const granted = new Map<string, boolean>()
    await Promise.all(
      [...needed].map(async (entry) => {
        const isMode = entry.startsWith(MODE_ACCESS_PREFIX)
        const key = isMode ? "access:mode" : entry
        const resourceId = isMode ? entry.slice(MODE_ACCESS_PREFIX.length) : undefined
        granted.set(entry, await gate.check({ userId, orgId }, key, resourceId))
      })
    )

    const response = resolveModeWorkspace({
      orgId,
      applications,
      requestedModeId,
      version: snapshot.version,
      hasPermission: (key) => granted.get(key) ?? false,
    })

    return ok({ data: response, msg: "Workspace retrieved successfully" })
  }

  return { getForUser }
}

export type WorkspaceService = ReturnType<typeof createWorkspaceService>

export const workspaceService = createWorkspaceService()
