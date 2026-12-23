import { getEntitlementSnapshot } from "@avuny/entitlements"
import {
  canAccess,
  canAccessMode,
  parsePermissionKey,
  resolveModeWorkspace,
  type ModeWorkspaceResponse,
  type ModuleState,
  type ProductModuleKey,
  type FeatureState,
} from "@avuny/contracts"
import { db } from "../../db.js"
import { permissionResolver, type PermissionResolver } from "../role/index.js"
import {
  createWorkspaceRepository,
  type WorkspaceRepository,
} from "./workspace.repository.js"
import { assembleAssignedApplications, assembleGlobalDestinations } from "./workspace.assemble.js"

// ---------- Ports ----------

export interface WorkspaceSubject {
  userId: string
  orgId: string
}

/** One permission the resolver will be asked about, keyed by the string it is looked up by. */
export interface WorkspacePermissionEntry {
  /** The value `hasPermission` is called with, for example `read:item` or `access:mode#<modeId>`. */
  entry: string
  /** The permission key itself, which always parses as `action:resource`. */
  key: string
  /** The record the key is scoped to, for a resource-scoped permission such as `access:mode`. */
  resourceId?: string
}

export interface WorkspacePermissionSession {
  /**
   * Whether the subject holds a managed (staff) membership. Portal members hold no roles and
   * resolve to the same "none" as a stranger, so this is deliberately not called membership:
   * both are refused the staff workspace, with a message true of both.
   */
  isManagedMember: boolean
  /** Answer every entry in memory against the one resolve this session opened with. */
  allowed(entries: readonly WorkspacePermissionEntry[]): Map<string, boolean>
  /**
   * Mode access for the modes this organization actually offers (#735).
   *
   * `allowed` answers `access:mode` from the member's statements alone, which cannot name a mode
   * that exists only in one organization's catalog. This takes the catalog the caller just
   * assembled, so a member holding only global system roles opens those modes by default while an
   * explicit deny still wins. No other permission is affected.
   */
  allowedModes(modeIds: readonly string[]): Map<string, boolean>
}

export interface WorkspacePermissionGate {
  /**
   * One resolve per request. The workspace endpoint is called on every screen load and asks
   * about a key per destination, per widget and per mode; the resolver reads membership fresh
   * on every call, so the membership answer and every permission derive from this single read.
   */
  open(subject: WorkspaceSubject): Promise<WorkspacePermissionSession>
}

export interface WorkspaceEntitlementSource {
  snapshot(orgId: string): Promise<{
    version: number
    modules: Partial<Record<ProductModuleKey, { state: ModuleState }>>
    featureStates?: Record<string, FeatureState>
    /** `full` or `restricted`; a restricted organization keeps its readable modules reachable. */
    accessState?: string
  }>
}

/**
 * Adapter over the role module's permission resolver, which is what the checker itself uses.
 *
 * The resolver reads a member's statements once and caches them; the checker then evaluates each
 * key against that. Going through `check` per key re-enters the resolver for every key, which is one
 * round trip per key on the endpoint every screen load calls. Resolving once here and evaluating in
 * memory keeps the same answer with one read.
 */
export function createPermissionResolverWorkspaceGate(
  resolver: PermissionResolver = permissionResolver
): WorkspacePermissionGate {
  return {
    async open({ userId, orgId }) {
      const effective = await resolver.resolve(orgId, userId)
      return {
        isManagedMember: effective.kind !== "none",
        allowed(entries) {
          const granted = new Map<string, boolean>()
          for (const { entry, key, resourceId } of entries) {
            const { action, resource } = parsePermissionKey(key)
            granted.set(entry, canAccess(effective, { action, resource, resourceId }))
          }
          return granted
        },
        allowedModes(modeIds) {
          const granted = new Map<string, boolean>()
          for (const modeId of modeIds)
            granted.set(modeId, canAccessMode(effective, modeId, modeIds))
          return granted
        },
      }
    },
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
  /** Readiness is per platform; defaults to web, as the navigation endpoint does. */
  platform?: "web" | "mobile"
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
  const gate = deps.gate ?? createPermissionResolverWorkspaceGate()
  const source = deps.source ?? workspaceEntitlementSource

  async function getForUser({
    userId,
    orgId,
    lang,
    platform,
    requestedModeId,
  }: GetWorkspaceInput): Promise<
    | { success: true; data: ModeWorkspaceResponse }
    | { success: false; error: "ROLE_PERMISSION_DENIED"; msg: string }
  > {
    // Managed membership first, mirroring the dashboard widget endpoint: a stranger (or a
    // portal member, who holds no roles) gets a refusal, not an empty workspace echoing the
    // org id and entitlement version back as an oracle.
    const session = await gate.open({ userId, orgId })
    if (!session.isManagedMember)
      return { success: false, error: "ROLE_PERMISSION_DENIED", msg: "No workspace access for this organization" }

    const [rows, snapshot] = await Promise.all([
      repository.loadWorkspaceRows(orgId),
      source.snapshot(orgId),
    ])

    const moduleStates = Object.fromEntries(
      Object.entries(snapshot.modules).map(([key, value]) => [key, value.state])
    ) as Partial<Record<ProductModuleKey, ModuleState>>

    const applications = assembleAssignedApplications({
      ...rows,
      moduleStates,
      featureStates: snapshot.featureStates ?? {},
      accessState: snapshot.accessState,
      platform: platform ?? "web",
      lang,
    })

    // Collect every permission the resolver can ask for, once each, then answer them in one pass.
    const needed = new Map<string, WorkspacePermissionEntry>()
    for (const application of applications)
      for (const mode of application.modes) {
        const modeEntry = MODE_ACCESS_PREFIX + mode.modeId
        needed.set(modeEntry, {
          entry: modeEntry,
          key: "access:mode",
          resourceId: mode.modeId,
        })
        for (const section of mode.sections)
          for (const destination of section.destinations)
            for (const key of destination.permissionKeys)
              needed.set(key, { entry: key, key })
        for (const widget of mode.widgets) {
          for (const key of widget.access.keys) needed.set(key, { entry: key, key })
          for (const key of widget.access.extra ?? []) needed.set(key, { entry: key, key })
        }
      }

    const globals = assembleGlobalDestinations({ lang, platform: platform ?? "web", moduleStates })
    for (const global of globals)
      for (const key of global.permissionKeys) needed.set(key, { entry: key, key })

    const granted = session.allowed([...needed.values()])

    // Mode access is decided against this organization's own catalog (#735): a global system
    // role's statements are code and can never name a mode only this organization's applications
    // publish, so the session answers those from the catalog it was just given.
    const catalogModeIds = applications.flatMap((application) =>
      application.modes.map((mode) => mode.modeId)
    )
    if (catalogModeIds.length > 0) {
      const modeGrants = session.allowedModes(catalogModeIds)
      for (const modeId of catalogModeIds)
        granted.set(MODE_ACCESS_PREFIX + modeId, modeGrants.get(modeId) ?? false)
    }

    const response = resolveModeWorkspace({
      orgId,
      applications,
      globals,
      requestedModeId,
      version: snapshot.version,
      hasPermission: (key) => granted.get(key) ?? false,
    })

    return { success: true, data: response }
  }

  return { getForUser }
}

export type WorkspaceService = ReturnType<typeof createWorkspaceService>

export const workspaceService = createWorkspaceService()
