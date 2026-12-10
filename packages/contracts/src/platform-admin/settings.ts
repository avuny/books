/**
 * Platform settings the admin app edits (#1088). The defaults document itself lives in the
 * entitlement vocabulary (`NewOrgDefaultsSchema` in `entitlement/new-org-defaults.ts`) because the
 * creation path reads it too; this file carries the error codes the route maps to HTTP.
 */

export const PlatformSettingsErrorCode = {
  /**
   * The plan code the defaults point at is not a plan that exists. A body that breaks the shape or
   * a bound is refused by the route's body schema instead, as VALIDATION_ERROR with the field named.
   */
  PLAN_NOT_FOUND: "PLAN_NOT_FOUND",
} as const
export type PlatformSettingsErrorCode =
  (typeof PlatformSettingsErrorCode)[keyof typeof PlatformSettingsErrorCode]
