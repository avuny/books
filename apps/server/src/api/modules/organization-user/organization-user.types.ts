import type { PermissionChecker } from "../role/index.js"
import type { createOrganizationUserRepository } from "./organization-user.repository.js"
import type { createOrganizationUserService } from "./organization-user.service.js"
import type { ActivityLog, ActivityLogEntry } from "../activity-log/activity-log.port.js"
import type { PosPinHasher } from "./pos-pin.crypto.js"

export type OrganizationUserService = ReturnType<
  typeof createOrganizationUserService
>
export type OrganizationUserRepository = ReturnType<
  typeof createOrganizationUserRepository
>
export type { MemberWithOrganizationAndUser } from "./organization-user.repository.js"

export type { PermissionChecker }

export type { ActivityLog, ActivityLogEntry }
export type { PosPinHasher }

/** Plan limits. `null` means unlimited. */
export type MemberLimitResource = "managedUsers" | "portalUsers"
export type InvitationChannelName = "email" | "whatsapp"

export interface Limits {
  getMax(orgId: string, resource: MemberLimitResource): Promise<number | null>
  isChannelAllowed(orgId: string, channel: InvitationChannelName): Promise<boolean>
}

export interface OrganizationUserServiceDeps {
  repository: OrganizationUserRepository
  permissions?: PermissionChecker
  activityLog?: ActivityLog
  limits?: Limits
  posPinHasher?: PosPinHasher
  /** Which `POS_PIN_PEPPER` secret the hasher was built from; stored with every hash. */
  posPinPepperVersion?: number
  now?: () => Date
}

