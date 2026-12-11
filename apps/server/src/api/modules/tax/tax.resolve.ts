/**
 * The rule matcher lives in `@avuny/contracts/tax` so the server and any preview share one implementation
 * (#1041). This module keeps the historical import path for the tax service and its tests.
 */
export {
  resolveRule,
  type RuleCandidate,
  type RuleContext,
} from "@avuny/contracts/tax"
