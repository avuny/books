/**
 * Tax module constants. Rates are integer basis points (D-TAX-5), money is bigint minor units
 * in the organization currency (T2, T3). No statutory number lives here (T4): rates, brackets
 * and thresholds are data, entered and signed off by people.
 */

export const TAX_BEHAVIORS = ["ADDED", "INCLUDED", "WITHHELD", "EXEMPT", "ZERO_RATED"] as const
export type TaxBehavior = (typeof TAX_BEHAVIORS)[number]

/** Base a group member is computed on. `NET_PLUS_PREVIOUS` is the compound case. */
export const TAX_COMPONENT_BASES = ["NET", "NET_PLUS_PREVIOUS"] as const
export type TaxComponentBase = (typeof TAX_COMPONENT_BASES)[number]

/** Base a withheld component is computed on. */
export const TAX_WITHHOLDING_BASES = ["NET", "GROSS"] as const
export type TaxWithholdingBase = (typeof TAX_WITHHOLDING_BASES)[number]

/** `PER_LINE` is the default (D-TAX-4); `PER_DOCUMENT` is an organization or document option. */
export const TAX_ROUNDING_MODES = ["PER_LINE", "PER_DOCUMENT"] as const
export type TaxRoundingMode = (typeof TAX_ROUNDING_MODES)[number]
export const TAX_DEFAULT_ROUNDING_MODE: TaxRoundingMode = "PER_LINE"

/** Basis points: 10000 bps is 100 percent. */
export const TAX_BPS_DENOMINATOR = 10000n
export const TAX_RATE_BPS_MIN = 0
export const TAX_RATE_BPS_MAX = 10000

/** Largest absolute amount, in minor units, the calculator accepts or produces. */
export const TAX_MAX_AMOUNT_MINOR = 999_999_999_999_999n

export const TAX_MAX_COMPONENTS_PER_LINE = 8
export const TAX_MAX_LINES_PER_DOCUMENT = 2000
export const TAX_MAX_BRACKETS = 32
