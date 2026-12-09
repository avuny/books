/**
 * Platform settings the admin app edits (#1088). The defaults document itself lives in the
 * entitlement vocabulary (`NewOrgDefaultsSchema` in `entitlement/new-org-defaults.ts`) because the
 * creation path reads it too; this file carries the error codes the route maps to HTTP.
 */

export const PlatformSettingsErrorCode = {
  /** The body does not parse as the defaults document, or a bound was broken. */
  INVALID_DEFAULTS: "INVALID_DEFAULTS",
  /** The plan code the defaults point at is not a plan that exists. */
  PLAN_NOT_FOUND: "PLAN_NOT_FOUND",
} as const
export type PlatformSettingsErrorCode =
  (typeof PlatformSettingsErrorCode)[keyof typeof PlatformSettingsErrorCode]
