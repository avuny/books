/**
 * Organization-level assembly costing policy: the typed settings contract.
 *
 * Design and rationale: docs/modules/assembly-order/COSTING-SETTINGS.md (issue #791). This file is
 * the contract only. The settings table, its append-only history table and the resolver arrive with
 * the implementation slice, which waits on the migration sequence on #479; nothing here names a
 * table, a column or a migration number.
 *
 * Two rules live in the contract itself, because both are refusals rather than defaults:
 *
 *   - `MACHINE_HOURS` and `LABOUR_HOURS` are reserved. The owner direction names them as overhead
 *     bases, so they stay in the enum and stay visible, but no time is captured in the product yet,
 *     so a write naming one is refused with ASSEMBLY_OVERHEAD_BASIS_UNSUPPORTED instead of being
 *     stored and silently doing nothing.
 *   - the variance treatment is not writable at all while the accountant's answer is unconfirmed, so
 *     the update payload has no field for it. A settings row cannot supply a statutory treatment.
 */
import { z } from "@avuny/zod"

/* ---------- bases ---------- */

export const ASSEMBLY_OVERHEAD_BASES = [
  "NONE",
  "PRODUCTION_UNITS",
  "MACHINE_HOURS",
  "LABOUR_HOURS",
] as const
export type AssemblyOverheadBasis = (typeof ASSEMBLY_OVERHEAD_BASES)[number]

/** Bases a write may set today: the only measure the product captures is produced quantity. */
export const ASSEMBLY_OVERHEAD_BASES_SUPPORTED = ["NONE", "PRODUCTION_UNITS"] as const
export type SupportedAssemblyOverheadBasis = (typeof ASSEMBLY_OVERHEAD_BASES_SUPPORTED)[number]

/**
 * Named by the owner direction, in the contract, and refused at write time until the measure exists
 * (machine run time, or a per-operation time entry that sums to hours per cost type).
 */
export const ASSEMBLY_OVERHEAD_BASES_RESERVED = ["MACHINE_HOURS", "LABOUR_HOURS"] as const
export type ReservedAssemblyOverheadBasis = (typeof ASSEMBLY_OVERHEAD_BASES_RESERVED)[number]

export const isAssemblyOverheadBasisSupported = (
  basis: AssemblyOverheadBasis
): basis is SupportedAssemblyOverheadBasis =>
  (ASSEMBLY_OVERHEAD_BASES_SUPPORTED as readonly string[]).includes(basis)

/* ---------- variance treatment ---------- */

/**
 * The accountant's answer, represented as a value. Both options are named in the decision request
 * (D1 and D2 on #479); neither is approved yet, which is why nothing writes this field.
 */
export const ASSEMBLY_VARIANCE_TREATMENTS = [
  "OVER_TO_COGS_UNDER_PERIOD_EXPENSE",
  "OVER_AND_UNDER_TO_COGS",
] as const
export type AssemblyVarianceTreatment = (typeof ASSEMBLY_VARIANCE_TREATMENTS)[number]

/* ---------- defaults ---------- */

export interface AssemblyCostingSettings {
  overheadBasis: AssemblyOverheadBasis
  /** Minor units per produced unit. Null exactly when the basis is NONE. */
  overheadRateMinor: string | null
  /** ISO date (yyyy-mm-dd) the rate applies from. Null with a null rate. */
  overheadRateEffectiveFrom: string | null
  periodEndCloseEnabled: boolean
  /** Explicit review is the default and cannot be switched off while the treatment is unconfirmed. */
  periodEndRequiresApproval: boolean
  /** Null means unconfirmed. Never defaulted. */
  varianceTreatment: AssemblyVarianceTreatment | null
}

/** What an organization starts with: overhead entered by hand, no close entry, explicit review. */
export const DEFAULT_ASSEMBLY_COSTING_SETTINGS: AssemblyCostingSettings = {
  overheadBasis: "NONE",
  overheadRateMinor: null,
  overheadRateEffectiveFrom: null,
  periodEndCloseEnabled: false,
  periodEndRequiresApproval: true,
  varianceTreatment: null,
}

/* ---------- error codes ---------- */

export const AssemblyCostingSettingsErrorCode = {
  /** A reserved basis: the option exists, the measure behind it does not yet. */
  ASSEMBLY_OVERHEAD_BASIS_UNSUPPORTED: "ASSEMBLY_OVERHEAD_BASIS_UNSUPPORTED",
  /** A basis other than NONE needs its rate. */
  ASSEMBLY_COSTING_RATE_REQUIRED: "ASSEMBLY_COSTING_RATE_REQUIRED",
  /** NONE means overhead is entered by hand, so a rate would be a policy nobody applies. */
  ASSEMBLY_COSTING_RATE_NOT_ALLOWED: "ASSEMBLY_COSTING_RATE_NOT_ALLOWED",
  /** A rate that starts inside a closed period would restate it. */
  ASSEMBLY_COSTING_EFFECTIVE_DATE_IN_CLOSED_PERIOD:
    "ASSEMBLY_COSTING_EFFECTIVE_DATE_IN_CLOSED_PERIOD",
  /** Explicit review cannot be turned off until the accountant records the treatment. */
  ASSEMBLY_COSTING_APPROVAL_CANNOT_BE_DISABLED: "ASSEMBLY_COSTING_APPROVAL_CANNOT_BE_DISABLED",
} as const
export type AssemblyCostingSettingsErrorCode =
  (typeof AssemblyCostingSettingsErrorCode)[keyof typeof AssemblyCostingSettingsErrorCode]

/* ---------- schemas ---------- */

const rateMinor = z.string().trim().regex(/^\d{1,15}$/, "Invalid amount")
const effectiveDate = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date (yyyy-mm-dd)")

export const AssemblyOverheadBasisSchema = z.enum(ASSEMBLY_OVERHEAD_BASES)
export const SupportedAssemblyOverheadBasisSchema = z.enum(ASSEMBLY_OVERHEAD_BASES_SUPPORTED)
export const AssemblyVarianceTreatmentSchema = z.enum(ASSEMBLY_VARIANCE_TREATMENTS)

/** The resolved policy as the API returns it. Row metadata (who, when) belongs to the table. */
export const AssemblyCostingSettingsSchema = z.object({
  overheadBasis: AssemblyOverheadBasisSchema,
  overheadRateMinor: rateMinor.nullable(),
  overheadRateEffectiveFrom: effectiveDate.nullable(),
  periodEndCloseEnabled: z.boolean(),
  periodEndRequiresApproval: z.boolean(),
  varianceTreatment: AssemblyVarianceTreatmentSchema.nullable(),
})
export type AssemblyCostingSettingsDto = z.infer<typeof AssemblyCostingSettingsSchema>

/**
 * What a caller may change. No `varianceTreatment`: that value is the accountant's, and until it is
 * recorded nothing may write it. Unknown keys are stripped rather than stored.
 */
export const UpdateAssemblyCostingSettingsSchema = z
  .object({
    overheadBasis: AssemblyOverheadBasisSchema,
    overheadRateMinor: rateMinor.nullish(),
    overheadRateEffectiveFrom: effectiveDate.nullish(),
    periodEndCloseEnabled: z.boolean().optional(),
    periodEndRequiresApproval: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (!isAssemblyOverheadBasisSupported(v.overheadBasis)) {
      ctx.addIssue({
        code: "custom",
        path: ["overheadBasis"],
        message:
          "This overhead basis is reserved: the system does not capture that measure yet, so it cannot be applied.",
      })
      return
    }
    const rate = v.overheadRateMinor ?? null
    if (v.overheadBasis !== "NONE" && rate === null) {
      ctx.addIssue({
        code: "custom",
        path: ["overheadRateMinor"],
        message: "An overhead rate is required for this basis.",
      })
    }
    if (v.overheadBasis === "NONE" && rate !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["overheadRateMinor"],
        message: "A basis of NONE applies no rate; clear the rate or choose a basis.",
      })
    }
    if (rate === null && (v.overheadRateEffectiveFrom ?? null) !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["overheadRateEffectiveFrom"],
        message: "An effective date needs a rate.",
      })
    }
    if (v.periodEndRequiresApproval === false) {
      ctx.addIssue({
        code: "custom",
        path: ["periodEndRequiresApproval"],
        message:
          "Explicit review cannot be switched off until the accountant records the variance treatment.",
      })
    }
  })
export type UpdateAssemblyCostingSettingsInput = z.infer<typeof UpdateAssemblyCostingSettingsSchema>

/** Applies a validated update over the current policy. The only place the two are combined. */
export const mergeAssemblyCostingSettings = (
  current: AssemblyCostingSettings,
  input: UpdateAssemblyCostingSettingsInput
): AssemblyCostingSettings => {
  const rate = input.overheadRateMinor ?? null
  return {
    overheadBasis: input.overheadBasis,
    overheadRateMinor: rate,
    overheadRateEffectiveFrom: rate === null ? null : (input.overheadRateEffectiveFrom ?? null),
    periodEndCloseEnabled: input.periodEndCloseEnabled ?? current.periodEndCloseEnabled,
    periodEndRequiresApproval: input.periodEndRequiresApproval ?? current.periodEndRequiresApproval,
    varianceTreatment: current.varianceTreatment,
  }
}
