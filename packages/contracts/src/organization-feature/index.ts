import { z } from "@avuny/zod"
import { FEATURE_STATES } from "../entitlement/constants.js"

/** Organization feature switches (FEATURES-SPEC 6 and 8b). */

export const OrganizationFeatureErrorCode = {
  FEATURE_NOT_IN_PLAN: "FEATURE_NOT_IN_PLAN",
  FEATURE_FROZEN: "FEATURE_FROZEN",
  FEATURE_NEEDS_SETUP: "FEATURE_NEEDS_SETUP",
  FEATURE_CANNOT_DISABLE: "FEATURE_CANNOT_DISABLE",
} as const
export type OrganizationFeatureErrorCode =
  (typeof OrganizationFeatureErrorCode)[keyof typeof OrganizationFeatureErrorCode]

export const OrganizationFeatureStateSchema = z.object({
  key: z.string(),
  state: z.enum(FEATURE_STATES),
})

export const OrganizationFeatureListResponseSchema = z.object({
  features: z.array(OrganizationFeatureStateSchema),
})
export type OrganizationFeatureListResponse = z.infer<
  typeof OrganizationFeatureListResponseSchema
>

export const SetOrganizationFeatureBodySchema = z.object({
  enabled: z.boolean(),
})
export type SetOrganizationFeatureBody = z.infer<
  typeof SetOrganizationFeatureBodySchema
>

/** What stops a feature from being switched off, as data for the Settings screen. */
export const DisableBlockerSchema = z.object({
  code: z.enum([
    "FEATURE_IRREVERSIBLE",
    "FEATURE_LOCKED_IN_USE",
    "FEATURE_IN_USE",
    "FEATURE_HAS_DRAFTS",
    "FEATURE_HAS_DEPENDENTS",
  ]),
  key: z.string(),
  count: z.number().int().optional(),
  reason: z.string().optional(),
  dependents: z.array(z.string()).optional(),
})
export type DisableBlockerDto = z.infer<typeof DisableBlockerSchema>

export const OrganizationFeatureBlockedResponseSchema = z.object({
  success: z.literal(false),
  type: z.string(),
  code: z.string(),
  message: z.string(),
  blockers: z.array(DisableBlockerSchema).optional(),
  /** Setup steps still missing, when the code is FEATURE_NEEDS_SETUP. */
  missing: z.array(z.string()).optional(),
})
