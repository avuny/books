import { z } from "@avuny/zod"
import { MODULE_STATES } from "../entitlement/constants.js"

/**
 * Organization module switches (SPEC 2.1, R2). The plan decides which modules are entitled; these
 * routes read and write the organization's own switch on top of that. A missing row means the
 * catalog default, so the list always answers with the resolved state as well as the switch.
 */

export const OrganizationModuleErrorCode = {
  MODULE_NOT_SWITCHABLE: "MODULE_NOT_SWITCHABLE",
  MODULE_NOT_IN_PLAN: "MODULE_NOT_IN_PLAN",
  MODULE_BLOCKED_BY_DEPENDENCY: "MODULE_BLOCKED_BY_DEPENDENCY",
  MODULE_HAS_ENABLED_DEPENDENT: "MODULE_HAS_ENABLED_DEPENDENT",
  MODULE_IN_USE: "MODULE_IN_USE",
} as const
export type OrganizationModuleErrorCode =
  (typeof OrganizationModuleErrorCode)[keyof typeof OrganizationModuleErrorCode]

export const OrganizationModuleStateSchema = z.object({
  /** The product module key, e.g. `hr_attendance`. */
  key: z.string(),
  /** Resolved state from the entitlement snapshot. */
  state: z.enum(MODULE_STATES),
  /** Whether the plan includes it; false is the `locked` case an upgrade prompt reads. */
  entitled: z.boolean(),
  /** The owner's switch, or the catalog default when the owner never touched it. */
  switchedOn: z.boolean(),
  /** Can the owner switch it at all (core cannot). */
  switchable: z.boolean(),
  /** Modules this one needs enabled, so the screen can say which one blocks it. */
  dependsOn: z.array(z.string()),
})
export type OrganizationModuleState = z.infer<
  typeof OrganizationModuleStateSchema
>

export const OrganizationModuleListResponseSchema = z.object({
  modules: z.array(OrganizationModuleStateSchema),
  /**
   * Why the plan's modules are locked when the subscription itself is over (#1995): `"trial"` for a
   * lapsed trial, `"plan"` for an ended paid plan, `null` while a subscription is live (including a
   * genuinely free organization). The screen reads this so a lapsed organization is not told the
   * free-plan sentence "not included in your plan" about modules it had.
   */
  planEnded: z.enum(["trial", "plan"]).nullable(),
})
export type OrganizationModuleListResponse = z.infer<
  typeof OrganizationModuleListResponseSchema
>

export const SetOrganizationModuleBodySchema = z.object({
  enabled: z.boolean(),
})
export type SetOrganizationModuleBody = z.infer<
  typeof SetOrganizationModuleBodySchema
>

/** A refused switch, as data: which code, and the module that caused it. */
export const OrganizationModuleBlockedResponseSchema = z.object({
  success: z.literal(false),
  type: z.string(),
  code: z.string(),
  message: z.string(),
  /** The dependency (enabling) or the enabled dependent (disabling) that refused the switch. */
  module: z.string().optional(),
  /**
   * Why the module itself refused to be switched off (#979): the facts the owning module reported,
   * each with a code and the sentence to show beside the switch. Absent on every other refusal.
   */
  blockers: z
    .array(z.object({ code: z.string(), message: z.string() }))
    .optional(),
})
