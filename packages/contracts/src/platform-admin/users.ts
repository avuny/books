import { z } from "@avuny/zod"

/**
 * Tenant users screens (A4-03). Identity, organizations, roles, status and last sign-in. No
 * password hash, token or session secret is ever returned (PA-R11). Replaces the old /admin routes.
 */

export const PlatformUserErrorCode = {
  USER_NOT_FOUND: "USER_NOT_FOUND",
  INVALID_CURSOR: "INVALID_CURSOR",
  ALREADY_DISABLED: "ALREADY_DISABLED",
  NOT_DISABLED: "NOT_DISABLED",
  /** Users that hold the legacy `admin` platform role cannot be disabled from here. */
  PROTECTED_USER: "PROTECTED_USER",
} as const
export type PlatformUserErrorCode =
  (typeof PlatformUserErrorCode)[keyof typeof PlatformUserErrorCode]

export const PlatformUserListQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["active", "suspended"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(200).optional(),
})
export type PlatformUserListQuery = z.infer<typeof PlatformUserListQuerySchema>

export const PlatformUserListItemSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  email: z.string().nullable(),
  status: z.string(),
  lastSignInAt: z.string().nullable(),
  organizationCount: z.number().int(),
  createdAt: z.string(),
})
export type PlatformUserListItem = z.infer<typeof PlatformUserListItemSchema>

export const PlatformUserListSchema = z.object({
  items: z.array(PlatformUserListItemSchema),
  nextCursor: z.string().nullable(),
})
export type PlatformUserList = z.infer<typeof PlatformUserListSchema>

export const PlatformUserDetailSchema = PlatformUserListItemSchema.extend({
  suspendedAt: z.string().nullable(),
  suspendedReason: z.string().nullable(),
  lastActiveAt: z.string().nullable(),
  identifiers: z.array(
    z.object({
      type: z.string(),
      value: z.string(),
      isPrimary: z.boolean(),
      verified: z.boolean(),
    })
  ),
  memberships: z.array(
    z.object({
      organizationId: z.string().uuid(),
      organizationCode: z.string(),
      organizationName: z.string(),
      type: z.string(),
      isActive: z.boolean(),
      roles: z.array(z.string()),
    })
  ),
  activeSessions: z.number().int(),
})
export type PlatformUserDetail = z.infer<typeof PlatformUserDetailSchema>

export const PlatformUserParamsSchema = z.object({ userId: z.string().uuid() })

export const PlatformDisableUserSchema = z.object({
  reason: z.string().trim().min(1).max(500),
})
export type PlatformDisableUser = z.infer<typeof PlatformDisableUserSchema>

export const PlatformRevokedSessionsSchema = z.object({ revoked: z.number().int() })
