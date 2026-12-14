import { OrganizationModuleErrorCode as Code } from "@avuny/contracts"
import type { ModuleSwitchResult } from "@avuny/entitlements"

/**
 * How a refused switch is explained to the client. Its own file so the shape can be tested without
 * a database, and so the route reads as wiring rather than message text.
 */
export const messageFor = (code: string, module: string | undefined): string => {
  switch (code) {
    case Code.MODULE_NOT_SWITCHABLE:
      return "This module is always on and cannot be switched."
    case Code.MODULE_NOT_IN_PLAN:
      return "This module is not part of the organization's plan."
    case Code.MODULE_BLOCKED_BY_DEPENDENCY:
      return `Switch ${module ?? "its dependency"} on first.`
    case Code.MODULE_HAS_ENABLED_DEPENDENT:
      return `Switch ${module ?? "the dependent module"} off first.`
    case Code.MODULE_IN_USE:
      return "This module is still in use."
    default:
      return "The module cannot be switched."
  }
}

/**
 * The refusal as the client reads it. Exported so the shape can be tested without a database: the
 * blockers only travel with `MODULE_IN_USE`, and every other refusal keeps the body it had.
 */
export const moduleRefusalBody = (
  result: Extract<ModuleSwitchResult, { ok: false }>
) => ({
  success: false as const,
  type: "domain",
  code: result.code,
  message: messageFor(
    result.code,
    "module" in result ? result.module : undefined
  ),
  module: "module" in result ? result.module : undefined,
  blockers: result.code === "MODULE_IN_USE" ? result.blockers : undefined,
})

