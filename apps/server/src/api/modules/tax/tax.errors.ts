import type { ErrorMeta } from "@avuny/utils"
import type { TaxErrorCode } from "@avuny/contracts"

/**
 * A new or renamed tax error code has five places to reach, and only CI sees all five. Each was a red run on
 * 2026-12-11 (#1041):
 *  1. `TaxErrorCode` in `packages/contracts/src/tax/errors.ts` - the union every other place is checked against.
 *  2. This map. It is `satisfies Record<TaxErrorCode, ErrorMeta>`, so the server typecheck fails with "missing the
 *     following properties: <code>" when a code is in the union but not here.
 *  3. `packages/contracts/src/tax/locales/{en,ar}.json` - the contracts locale test fails on a code with no
 *     translation in both locales.
 *  4. `apps/server/src/api/intl/locales/tax/{en,ar}.json` - the server's copy of the same keys, which a route
 *     renders.
 *  5. The openapi generator. A route that documents a code it has not imported fails at `openapi:generate` with
 *     "<Code> is not defined", and that takes the typecheck, the unit tests and every e2e shard with it.
 */
export const taxErrorsHttpMap = {
  TAX_CODE_NOT_FOUND: { statusCode: 404, responseMessage: "Tax code not found" },
  TAX_CODE_INACTIVE: { statusCode: 422, responseMessage: "This tax code is not active" },
  TAX_RATE_NOT_EFFECTIVE: { statusCode: 422, responseMessage: "The tax code has no rate on the tax date" },
  TAX_RATE_OVERLAP: { statusCode: 409, responseMessage: "The rate period overlaps an existing rate" },
  TAX_RATE_NOT_FOUND: { statusCode: 404, responseMessage: "Tax rate not found" },
  TAX_SIGNOFF_REQUIRED: { statusCode: 422, responseMessage: "This tax code needs a sign-off before it can be activated" },
  TAX_CURRENCY_UNSUPPORTED: { statusCode: 422, responseMessage: "Tax is not available for this currency yet" },
  TAX_ACCOUNT_MAPPING_MISSING: { statusCode: 422, responseMessage: "A tax account mapping is missing" },
  TAX_LEGACY_MIXED_LINE: { statusCode: 422, responseMessage: "A line cannot use both a tax code and a legacy rate" },
  TAX_CODE_TAKEN: { statusCode: 409, responseMessage: "A tax code with this code already exists" },
  TAX_CODE_NOT_DRAFT: { statusCode: 422, responseMessage: "Only a draft tax code with no rates can be deleted" },
  TAX_DIRECTION_MISMATCH: { statusCode: 422, responseMessage: "This tax code does not apply to this document direction" },
  TAX_GROUP_NOT_FOUND: { statusCode: 404, responseMessage: "Tax group not found" },
  TAX_GROUP_INVALID: { statusCode: 422, responseMessage: "The tax group members are not valid" },
  TAX_GROUP_NOT_DRAFT: { statusCode: 422, responseMessage: "Only a draft tax group can be deleted" },
  TAX_CLASS_NOT_FOUND: { statusCode: 404, responseMessage: "Tax class not found" },
  TAX_CLASS_IN_USE: { statusCode: 422, responseMessage: "This tax class is used by a rule or a party profile" },
  TAX_RULE_INVALID: { statusCode: 422, responseMessage: "The tax rule is not valid" },
  TAX_RULE_NOT_FOUND: { statusCode: 404, responseMessage: "Tax rule not found" },
  TAX_CLASS_UNRESOLVED: { statusCode: 422, responseMessage: "No tax classification applies to this line" },
  TAX_RULE_UNRESOLVED: { statusCode: 422, responseMessage: "No tax rule matches this line's classification" },
  TAX_JURISDICTION_REQUIRED: { statusCode: 422, responseMessage: "A tax rule applies only to a region, and this document has no jurisdiction to compare it against" },
  TAX_REGION_NOT_USABLE: { statusCode: 422, responseMessage: "A tax rule cannot be scoped to a region yet: no jurisdiction source is wired, so a rule carrying one refuses every sale it would have matched. Leave the region empty until it is" },
  TAX_PARTY_PROFILE_NOT_FOUND: { statusCode: 404, responseMessage: "Tax party profile not found" },
  TAX_LINE_SNAPSHOT_EXISTS: { statusCode: 409, responseMessage: "A tax snapshot already exists for this document line" },
  TAX_CALC_NO_LINES: { statusCode: 422, responseMessage: "There are no lines to calculate" },
  TAX_CALC_TOO_MANY_LINES: { statusCode: 422, responseMessage: "There are too many lines to calculate" },
  TAX_CALC_NO_COMPONENTS: { statusCode: 422, responseMessage: "A line has no tax component" },
  TAX_CALC_TOO_MANY_COMPONENTS: { statusCode: 422, responseMessage: "A line has too many tax components" },
  TAX_CALC_INVALID_RATE: { statusCode: 422, responseMessage: "A tax rate is not valid" },
  TAX_CALC_MIXED_BEHAVIOR: { statusCode: 422, responseMessage: "A line mixes added and included tax" },
  TAX_CALC_INVALID_BASE: { statusCode: 422, responseMessage: "A tax base is not valid" },
  TAX_CALC_AMOUNT_OUT_OF_BOUNDS: { statusCode: 422, responseMessage: "An amount is outside the allowed range" },
  TAX_CALC_INVALID_BRACKETS: { statusCode: 422, responseMessage: "The tax brackets are not valid" },
  TAX_CALC_INVALID_PERIOD_SCALE: { statusCode: 422, responseMessage: "The period scale is not valid" },
} as const satisfies Record<TaxErrorCode, ErrorMeta>

/**
 * The shared translation denials this module can return (#2075), declared here
 * rather than imported from the org-structure module: the module dependency
 * graph is enforced by `module-deps.test.ts`, and `tax -> org-structure` is
 * not an edge the domain has. Four constants are cheaper than a false edge in
 * that graph, and the wording is the tax label's own.
 */
export const taxTranslationErrorsHttpMap = {
  TRANSLATION_MAP_INVALID: { statusCode: 422, responseMessage: "The name translations are not valid" },
  TRANSLATION_LOCALE_UNSUPPORTED: {
    statusCode: 422,
    responseMessage: "That locale is not enabled for this field",
  },
  TRANSLATION_VALUE_INVALID: { statusCode: 422, responseMessage: "A name translation value is not valid" },
  TRANSLATION_BASE_LOCALE_INVALID: {
    statusCode: 422,
    responseMessage: "The base language cannot be stored as a translation",
  },
} as const
