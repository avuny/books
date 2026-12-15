import { db } from "../../db.js"
import { getConfig } from "../../config.js"
import { permissionChecker } from "../role/index.js"
import { activityLogService } from "../activity-log/index.js"
import { createEntitlementLimits } from "./limits.js"
import { createOrganizationUserRepository } from "./organization-user.repository.js"
import { createOrganizationUserService } from "./organization-user.service.js"
import { createWebCryptoPosPinHasher } from "./pos-pin.crypto.js"
import type { OrganizationUserService } from "./organization-user.types.js"

let _serviceInstance: OrganizationUserService | undefined

export function getOrganizationUserService(): OrganizationUserService {
  if (!_serviceInstance) {
    const repository = createOrganizationUserRepository({ db })
    const config = getConfig()
    const pepper = config.POS_PIN_PEPPER
    _serviceInstance = createOrganizationUserService({
      repository,
      permissions: permissionChecker,
      activityLog: activityLogService,
      limits: createEntitlementLimits(),
      posPinHasher: pepper ? createWebCryptoPosPinHasher(pepper) : undefined,
      posPinPepperVersion: config.POS_PIN_PEPPER_VERSION,
    })
  }

  return _serviceInstance
}

export const organizationUserService = new Proxy({} as OrganizationUserService, {
  get(_target, prop) {
    return (getOrganizationUserService() as any)[prop]
  },
})
