import { ok, type Result } from "@avuny/utils"
import { retryOnceOnConnectionFailure } from "@avuny/db"
import { getEntitlementSnapshot } from "@avuny/entitlements"
import {
  APP_MODES,
  GLOBAL_DESTINATIONS,
  canAccessMode,
  resolveNavigation,
  type AppModeDef,
  type FeatureState,
  type GlobalDestinationDef,
  type ModePlatform,
  type ModuleState,
  type NavigationLang,
  type NavigationResponse,
  type OrganizationModeCatalogEntry,
  type PermissionKey,
  type ProductModuleKey,
} from "@avuny/contracts"
import { db } from "../../db.js"
import { permissionChecker, type PermissionChecker } from "../role/index.js"
import {
  createOrganizationModeCatalogSource,
  emptyOrganizationModeCatalogSource,
  type OrganizationModeCatalogSource,
} from "../shared/organization-mode-catalog.source.js"

/** Re-exported so the navigation route and its tests can name the port without a deep import. */
export type { OrganizationModeCatalogSource }

// ---------- Ports ----------

export interface NavigationSubject {
  userId: string
  orgId: string
}

/** Port: effective permission check, deny-wins and owner/membership rules enforced by the role module. */
export interface NavigationPermissionGate {
  check(
    subject: NavigationSubject,
    key: PermissionKey,
    resourceId?: string
  ): Promise<boolean>
  /**
   * Mode access for the modes this organization offers (#735). Optional so an existing test double
   * keeps working; when it is absent, mode keys fall back to `check` and nothing is inferred.
   */
  allowedModes?(
    subject: NavigationSubject,
    modeIds: readonly string[]
  ): Promise<Map<string, boolean>>
}

export interface NavigationSnapshot {
  version: number
  modules: Partial<Record<ProductModuleKey, { state: ModuleState }>>
  featureStates?: Record<string, FeatureState>
}

/** Port: the resolved entitlement snapshot (SaaS). Modes never read plans directly. */
export interface NavigationEntitlementSource {
  snapshot(orgId: string): Promise<NavigationSnapshot>
}

/** Out-of-the-box fallback (AGENTS.md convention). NEVER wire this in production: it grants nothing. */
export class DummyNavigationGate implements NavigationPermissionGate {
  async check(): Promise<boolean> {
    return false
  }
}

/** Adapter over the role module's permission checker (sidebar.permissions.ts precedent). */
export function createPermissionCheckerNavGate(
  checker: PermissionChecker = permissionChecker
): NavigationPermissionGate {
  return {
    check: ({ userId, orgId }, key, resourceId) =>
      checker.check({ userId }, key, { orgId, resourceId }),
    async allowedModes({ userId, orgId }, modeIds) {
      const granted = new Map<string, boolean>()
      const effective = await checker.resolveEffective?.(orgId, userId)
      for (const modeId of modeIds) {
        // No resolver wired: fall back to the per-key path, which infers nothing.
        granted.set(
          modeId,
          effective
            ? canAccessMode(effective, modeId, modeIds)
            : await checker.check({ userId }, "access:mode", {
                orgId,
                resourceId: modeId,
              })
        )
      }
      return granted
    },
  }
}

/** Entitlement snapshot through the SaaS resolver (sidebar.service.ts moduleGate precedent). */
export const entitlementSnapshotSource: NavigationEntitlementSource = {
  snapshot: (orgId) => getEntitlementSnapshot(db, orgId),
}

// ---------- Service ----------

export interface GetNavigationInput {
  userId: string
  orgId: string
  lang: NavigationLang
  platform: ModePlatform
}

export interface NavigationServiceDeps {
  gate?: NavigationPermissionGate
  source?: NavigationEntitlementSource
  modes?: readonly AppModeDef[]
  globals?: readonly GlobalDestinationDef[]
  /**
   * The organization's mode catalog (#1192). Its modes and their order decide which workspaces the
   * navigation can offer; the code-owned registry only supplies what is inside a mode. An empty
   * catalog keeps the registry list, which is the out-of-the-box fallback for an organization whose
   * assignments have not been read (tests, local).
   */
  catalog?: OrganizationModeCatalogSource
}

/**
 * The modes this organization offers, in catalog order.
 *
 * Data decides existence and order; code decides content. A mode id the code-owned registry does
 * not know is dropped rather than served as an empty workspace: an application version naming a
 * mode this build has no destinations for is a catalog that has run ahead of the client, and it must
 * show up as nothing rather than as a broken screen.
 */
export function modesForOrganization(
  catalog: readonly OrganizationModeCatalogEntry[],
  registry: readonly AppModeDef[]
): readonly AppModeDef[] {
  if (catalog.length === 0) return registry
  const byId = new Map(registry.map((mode) => [String(mode.id), mode]))
  const modes: AppModeDef[] = []
  for (const entry of catalog) {
    const mode = byId.get(entry.modeId)
    if (mode) modes.push(mode)
  }
  return modes
}

const keyId = (key: PermissionKey, resourceId?: string) =>
  `${key}#${resourceId ?? ""}`

/**
 * Orchestration for GET navigation (SPEC 7.3): load the entitlement snapshot and pre-evaluate
 * every permission the pure resolver can ask for, then resolve synchronously. The resolver is
 * pure; all I/O lives here. Personalized output: the route marks it private/no-store (SPEC 7.4).
 */
export function createNavigationService(deps: NavigationServiceDeps = {}) {
  const gate = deps.gate ?? createPermissionCheckerNavGate()
  const source = deps.source ?? entitlementSnapshotSource
  const registryModes = deps.modes ?? APP_MODES
  const globals = deps.globals ?? GLOBAL_DESTINATIONS
  const catalogSource = deps.catalog ?? emptyOrganizationModeCatalogSource

  async function getForUser({
    userId,
    orgId,
    lang,
    platform,
  }: GetNavigationInput): Promise<Result<NavigationResponse, never>> {
    const snapshot = await source.snapshot(orgId)
    // Which modes exist here is the organization's data, resolved once through the shared catalog.
    // The catalog read, the permission checks below and the mode-access read are declared
    // read-only (#1389, #1734 precedent in auth): a connection dropped under one of them is
    // retried once instead of answering the whole navigation read with a 500. The snapshot
    // above is deliberately not retried here - it can write on first read
    // (getEntitlementSnapshot recomputes), so no read-only declaration covers it.
    const modes = modesForOrganization(
      (
        await retryOnceOnConnectionFailure(
          () => catalogSource.catalog(orgId),
          { readOnly: true }
        )
      ).entries,
      registryModes
    )

    // Pre-evaluate: access:mode per mode plus every destination permission key (deduped).
    const needed = new Map<string, { key: PermissionKey; resourceId?: string }>()
    for (const m of modes)
      needed.set(keyId("access:mode", m.id), { key: "access:mode", resourceId: m.id })
    const destinations = [
      ...modes.flatMap((m) => m.destinations),
      ...globals,
    ]
    for (const d of destinations)
      for (const key of d.permissionKeys) needed.set(keyId(key), { key })

    const granted = new Map<string, boolean>()
    await Promise.all(
      [...needed.values()].map(async ({ key, resourceId }) => {
        granted.set(
          keyId(key, resourceId),
          // Each check retries on its own, so one dropped connection repeats that
          // read only, not the whole fan-out.
          await retryOnceOnConnectionFailure(
            () => gate.check({ userId, orgId }, key, resourceId),
            { readOnly: true }
          )
        )
      })
    )

    // Mode access is decided against the organization's own catalog (#735), so a member holding
    // only global system roles reaches a mode only this organization's applications publish.
    const catalogModeIds = modes.map((m) => m.id)
    if (catalogModeIds.length > 0) {
      const modeGrants = gate.allowedModes
        ? await retryOnceOnConnectionFailure(
            () => gate.allowedModes!({ userId, orgId }, catalogModeIds),
            { readOnly: true }
          )
        : undefined
      for (const modeId of catalogModeIds) {
        const key = keyId("access:mode", modeId)
        if (modeGrants) granted.set(key, modeGrants.get(modeId) ?? false)
      }
    }

    const moduleStates = Object.fromEntries(
      Object.entries(snapshot.modules).map(([k, v]) => [k, v.state])
    ) as Partial<Record<ProductModuleKey, ModuleState>>

    const resolution = resolveNavigation(
      {
        platform,
        lang,
        moduleStates,
        featureStates: snapshot.featureStates ?? {},
        hasPermission: (key, resourceId) =>
          granted.get(keyId(key, resourceId)) ?? false,
      },
      modes,
      globals
    )

    return ok({
      data: { ...resolution, orgId, version: snapshot.version },
      msg: "Navigation retrieved successfully",
    })
  }

  return { getForUser }
}

export type NavigationService = ReturnType<typeof createNavigationService>

export const navigationService = createNavigationService({
  catalog: createOrganizationModeCatalogSource({ db }),
})
