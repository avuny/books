import { z } from "@avuny/zod"
import { SeedChangeOpSchema } from "../role/seed-change.js"

/** Seed change requests for default role grants (A3-03). See role/seed-change.ts. */

export const PlatformSeedChangeErrorCode = {
  ROLE_NOT_FOUND: "ROLE_NOT_FOUND",
  /** The operations fail validation against the registry or the role definition. */
  CHANGE_INVALID: "CHANGE_INVALID",
  REQUEST_NOT_FOUND: "REQUEST_NOT_FOUND",
  REQUEST_CLOSED: "REQUEST_CLOSED",
} as const
export type PlatformSeedChangeErrorCode =
  (typeof PlatformSeedChangeErrorCode)[keyof typeof PlatformSeedChangeErrorCode]

export const PlatformStatementSchema = z.object({
  effect: z.enum(["allow", "deny"]),
  resource: z.string(),
  action: z.string(),
  resourceId: z.string(),
})

export const PlatformRoleDefaultSchema = z.object({
  name: z.string(),
  description: z.string(),
  statements: z.array(PlatformStatementSchema),
})
export const PlatformRoleDefaultsSchema = z.object({
  roles: z.array(PlatformRoleDefaultSchema),
})
export type PlatformRoleDefaults = z.infer<typeof PlatformRoleDefaultsSchema>

export const PlatformCreateSeedChangeSchema = z.object({
  roleName: z.string().min(1),
  title: z.string().trim().min(1).max(120),
  reason: z.string().trim().min(1).max(1000),
  ops: z.array(SeedChangeOpSchema).min(1).max(100),
})
export type PlatformCreateSeedChange = z.infer<typeof PlatformCreateSeedChangeSchema>

export const PlatformSeedChangeSchema = z.object({
  id: z.string().uuid(),
  roleName: z.string(),
  title: z.string(),
  reason: z.string(),
  status: z.enum(["open", "exported", "closed"]),
  ops: z.array(SeedChangeOpSchema),
  /** Effective permissions the role would gain or lose, from the current code definition. */
  gained: z.array(z.string()),
  lost: z.array(z.string()),
  /** Problems against the current definition (the code may have changed since). */
  problems: z.array(z.string()),
  /** Present only when there are no problems. */
  patch: z.string().nullable(),
  createdBy: z.string().nullable(),
  createdAt: z.string(),
  exportedAt: z.string().nullable(),
})
export type PlatformSeedChange = z.infer<typeof PlatformSeedChangeSchema>

export const PlatformSeedChangesSchema = z.object({
  requests: z.array(PlatformSeedChangeSchema),
})
export type PlatformSeedChanges = z.infer<typeof PlatformSeedChangesSchema>

export const PlatformSeedChangeParamsSchema = z.object({ id: z.string().uuid() })
