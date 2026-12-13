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

/**
 * Whether a document line's tax came from the organization's classification (#1390). `TAX_RESOLVED` means a
 * classification was found and priced; `TAX_NOT_CONFIGURED` means the organization has none, and the line is
 * allowed to proceed with that stated rather than as a zero that looks rated. Neither means "the tax came to
 * zero": a resolved code can legitimately be zero-rated or exempt.
 *
 * `TAX_UNKNOWN` is history only: rows written before the status existed, where the stored evidence cannot say
 * which of the other two applied. It is never written by new code, and it will never shrink - a count of it is
 * a record of how long the unrecorded path was open, not a backlog to clear.
 */
export const TAX_LINE_STATUSES = ["TAX_RESOLVED", "TAX_NOT_CONFIGURED", "TAX_UNKNOWN"] as const
export type TaxLineStatus = (typeof TAX_LINE_STATUSES)[number]

/**
 * Narrows a stored text column to the status union. The database CHECK constraint already guarantees the set,
 * so a value outside it means the schema and the code have drifted, which is worth an error rather than a cast.
 */
export function toTaxLineStatus(value: string): TaxLineStatus {
  const found = TAX_LINE_STATUSES.find((status) => status === value)
  if (!found) throw new Error(`unknown tax line status: ${value}`)
  return found
}

/** The statuses new code may write. `TAX_UNKNOWN` is deliberately absent. */
export const TAX_WRITABLE_LINE_STATUSES = ["TAX_RESOLVED", "TAX_NOT_CONFIGURED"] as const

/** Basis points: 10000 bps is 100 percent. */
export const TAX_BPS_DENOMINATOR = 10000n
export const TAX_RATE_BPS_MIN = 0
export const TAX_RATE_BPS_MAX = 10000

/** Largest absolute amount, in minor units, the calculator accepts or produces. */
export const TAX_MAX_AMOUNT_MINOR = 999_999_999_999_999n

export const TAX_MAX_COMPONENTS_PER_LINE = 8
export const TAX_MAX_LINES_PER_DOCUMENT = 2000
export const TAX_MAX_BRACKETS = 32

/* ---------- T2: storage constants ---------- */

export const TAX_CODE_KINDS = ["VAT", "WITHHOLDING", "INCOME", "TABLE", "STAMP", "OTHER"] as const
export type TaxCodeKind = (typeof TAX_CODE_KINDS)[number]

/** Kinds that count as statutory: activation needs a sign-off (T6, D-TAX-3). */
export const TAX_STATUTORY_KINDS = ["VAT", "WITHHOLDING", "INCOME", "TABLE", "STAMP"] as const satisfies readonly TaxCodeKind[]

export const TAX_DIRECTIONS = ["SALES", "PURCHASES", "BOTH", "PAYROLL"] as const
export type TaxDirection = (typeof TAX_DIRECTIONS)[number]

/** Starts DRAFT. ACTIVE needs sign-off for statutory kinds. INACTIVE hides it from new documents (T15). */
export const TAX_CODE_STATUSES = ["DRAFT", "ACTIVE", "INACTIVE"] as const
export type TaxCodeStatus = (typeof TAX_CODE_STATUSES)[number]
export const TAX_CODE_DEFAULT_STATUS: TaxCodeStatus = "DRAFT"

export const TAX_CLASS_KINDS = ["ITEM", "PARTY"] as const
export type TaxClassKind = (typeof TAX_CLASS_KINDS)[number]

export const TAX_DOCUMENT_TYPES = [
  "SALES_ORDER",
  "SALES_INVOICE",
  "SALES_CREDIT_NOTE",
  "PURCHASE_ORDER",
  "PURCHASE_RECEIPT",
  "VENDOR_BILL",
  "SUPPLIER_CREDIT_NOTE",
  "EXPENSE",
  "PAYROLL",
] as const
export type TaxDocumentType = (typeof TAX_DOCUMENT_TYPES)[number]

export const TAX_CODE_MAX_LENGTH = 40 // ck_tax_code_code_len
export const TAX_NAME_MAX_LENGTH = 120 // ck_tax_code_name_en_len, ck_tax_code_name_ar_len
export const TAX_SOURCE_REF_MAX_LENGTH = 500 // ck_tax_code_source_ref_len
export const TAX_NOTE_MAX_LENGTH = 500 // ck_tax_rate_note_len
export const TAX_REGISTRATION_NUMBER_MAX_LENGTH = 60 // ck_tax_party_profile_reg_len
export const TAX_REFERENCE_MAX_LENGTH = 120 // ck_tax_party_profile_cert_len
export const TAX_REGION_MAX_LENGTH = 60 // ck_tax_rule_region_len
export const TAX_GROUP_MAX_MEMBERS = TAX_MAX_COMPONENTS_PER_LINE // ck_tax_group_member_position
export const TAX_DATE_PATTERN = "^\\d{4}-\\d{2}-\\d{2}$"
