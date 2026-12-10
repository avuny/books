import { getEntitlementSnapshot, isFeatureEffective } from "@avuny/entitlements"

import { db } from "../../db.js"
import { config } from "../../config.js"
import { activityLogService } from "../activity-log/index.js"
import { createRoleRepository } from "./role.repository.js"
import {
  createPermissionResolver,
  createRbacPermissionChecker,
} from "./role.permissions.js"
import { createRoleService } from "./role.service.js"
import { createOrganizationModeCatalogSource } from "../shared/organization-mode-catalog.source.js"
import type {
  PermissionChecker,
  PermissionResolver,
  RoleRepository,
  PlanFeatures,
  RoleService,
} from "./role.types.js"

export const CUSTOM_ROLES_FEATURE = "feature.custom_roles"

/**
 * Custom roles follow the organization's `feature.custom_roles` entitlement (Pro, Max and Legacy by
 * default; editable per plan in the admin app). With the module gate off (tests, local) the rule
 * is not applied, like the other entitlement gates. Reading roles is never gated.
 */
const planFeatures: PlanFeatures = {
  async has(orgId) {
    if (config.API_MODULE_GATE === "off") return true
    const snapshot = await getEntitlementSnapshot(db, orgId)
    return isFeatureEffective(snapshot, CUSTOM_ROLES_FEATURE).effective
  },
}

let _repoInstance: RoleRepository | undefined
let _resolverInstance: PermissionResolver | undefined
let _checkerInstance: PermissionChecker | undefined
let _serviceInstance: RoleService | undefined

export function getRoleRepository(): RoleRepository {
  if (!_repoInstance) {
    _repoInstance = createRoleRepository({ db })
  }
  return _repoInstance
}

export function getPermissionResolver(): PermissionResolver {
  if (!_resolverInstance) {
    _resolverInstance = createPermissionResolver({
      repository: getRoleRepository(),
    })
  }
  return _resolverInstance
}

export function getPermissionChecker(): PermissionChecker {
  if (!_checkerInstance) {
    _checkerInstance = createRbacPermissionChecker({
      resolver: getPermissionResolver(),
    })
  }
  return _checkerInstance
}

export function getRoleService(): RoleService {
  if (!_serviceInstance) {
    _serviceInstance = createRoleService({
      repository: getRoleRepository(),
      resolver: getPermissionResolver(),
      features: planFeatures,
      activityLog: activityLogService,
      catalog: createOrganizationModeCatalogSource({ db }),
    })
  }
  return _serviceInstance
}

export const permissionResolver = new Proxy({} as PermissionResolver, {
  get(_target, prop) {
    return (getPermissionResolver() as any)[prop]
  },
})

export const permissionChecker = new Proxy({} as PermissionChecker, {
  get(_target, prop) {
    return (getPermissionChecker() as any)[prop]
  },
})

export const roleService = new Proxy({} as RoleService, {
  get(_target, prop) {
    return (getRoleService() as any)[prop]
  },
})

