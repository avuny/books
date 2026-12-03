import type { RoleErrorCode, TaxErrorCode } from "@avuny/contracts"
import { roleErrorsHttpMap } from "../role/index.js"
import { taxErrorsHttpMap } from "./tax.errors.js"

export const taxErrorMap = {
  ...taxErrorsHttpMap,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

/**
 * Per-route error map (payment-term precedent): only the codes the route can return, with their
 * literal status codes, claimed as the full union so handleResult accepts it. The narrow value
 * type keeps the route's error statuses inside the ones its OpenAPI responses declare.
 */
export function pickTaxErrors(): Record<
  TaxErrorCode | RoleErrorCode,
  (typeof roleErrorsHttpMap)["ROLE_PERMISSION_DENIED"]
>
export function pickTaxErrors<const K extends TaxErrorCode>(
  ...codes: K[]
): Record<
  TaxErrorCode | RoleErrorCode,
  (typeof taxErrorsHttpMap)[K] | (typeof roleErrorsHttpMap)["ROLE_PERMISSION_DENIED"]
>
export function pickTaxErrors(...codes: TaxErrorCode[]) {
  return Object.fromEntries([
    ["ROLE_PERMISSION_DENIED", roleErrorsHttpMap.ROLE_PERMISSION_DENIED],
    ...codes.map((c) => [c, taxErrorsHttpMap[c]]),
  ])
}
