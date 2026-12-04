import { ok, type Result } from "@avuny/utils"
import { getEntitlementSnapshot } from "@avuny/entitlements"
import {
  APP_MODES,
  GLOBAL_DESTINATIONS,
  resolveNavigation,
  type AppModeDef,
  type FeatureState,
  type GlobalDestinationDef,
  type ModePlatform,
  type ModuleState,
  type NavigationLang,
  type NavigationResponse,
  type PermissionKey,
  type ProductModuleKey,
} from "@avuny/contracts"
import { db } from "../../db.js"
import { permissionChecker, type PermissionChecker } from "../role/index.js"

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
  const modes = deps.modes ?? APP_MODES
  const globals = deps.globals ?? GLOBAL_DESTINATIONS

  async function getForUser({
    userId,
    orgId,
    lang,
    platform,
  }: GetNavigationInput): Promise<Result<NavigationResponse, never>> {
    const snapshot = await source.snapshot(orgId)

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
          await gate.check({ userId, orgId }, key, resourceId)
        )
      })
    )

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

export const navigationService = createNavigationService()
