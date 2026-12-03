export const UNIT_CONVERSION_SEARCH_MAX_LENGTH = 100
export const UNIT_CONVERSION_LIST_DEFAULT_PAGE_SIZE = 50
export const UNIT_CONVERSION_LIST_MAX_PAGE_SIZE = 100

export const UNIT_CONVERSION_AUDIT_EVENTS = {
  CONVERSION_CREATED: "unit_conversion.created",
  CONVERSION_UPDATED: "unit_conversion.updated",
  CONVERSION_DELETED: "unit_conversion.deleted",
} as const

export type UnitConversionAuditEvent =
  (typeof UNIT_CONVERSION_AUDIT_EVENTS)[keyof typeof UNIT_CONVERSION_AUDIT_EVENTS]

/**
 * Standard same-type conversion rules every organization starts with (system units, by symbol).
 * "1 from = factor to". Direct rules only: every useful pair is listed, nothing is chained.
 * Organizations can edit the factor or disable a rule. Seeding never overwrites an existing rule.
 */
export interface SystemUnitConversionDefinition {
  from: string
  to: string
  factor: string
}

export const SYSTEM_UNIT_CONVERSIONS: readonly SystemUnitConversionDefinition[] = [
  // weight
  { from: "kg", to: "g", factor: "1000" },
  { from: "kg", to: "mg", factor: "1000000" },
  { from: "g", to: "mg", factor: "1000" },
  { from: "t", to: "kg", factor: "1000" },
  { from: "t", to: "g", factor: "1000000" },
  { from: "t", to: "mg", factor: "1000000000" },
  // volume
  { from: "L", to: "mL", factor: "1000" },
  // length
  { from: "m", to: "cm", factor: "100" },
  { from: "m", to: "mm", factor: "1000" },
  { from: "cm", to: "mm", factor: "10" },
  { from: "km", to: "m", factor: "1000" },
  { from: "km", to: "cm", factor: "100000" },
  { from: "km", to: "mm", factor: "1000000" },
  // count
  { from: "doz", to: "pc", factor: "12" },
]
