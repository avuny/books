/**
 * Organization-level assembly costing policy: the typed settings contract.
 *
 * Design and rationale: docs/modules/assembly-order/COSTING-SETTINGS.md (issue #791). This file is
 * the contract only. The settings table, its append-only history table and the resolver arrive with
 * the implementation slice, which waits on the migration sequence on #479; nothing here names a
 * table, a column or a migration number.
 *
 * Three rules live in the contract itself, because each is a refusal rather than a default:
 *
 *   - `MACHINE_HOURS` and `LABOUR_HOURS` are reserved. The owner direction names them as overhead
 *     bases, so they stay in the enum and stay visible, but no time is captured in the product yet,
 *     so a write naming one is refused with ASSEMBLY_OVERHEAD_BASIS_UNSUPPORTED instead of being
 *     stored and silently doing nothing.
 *   - the period-end close cannot be switched on while the variance treatment is unconfirmed, and
 *     explicit review cannot be switched off. The close is the door to the journal the owner direction
 *     keeps shut until the accountant answers, so it is refused rather than stored and ignored. The
 *     update payload has no treatment field at all, so both switches are unreachable by any caller
 *     today: the contract refuses them unconditionally, and they open in the change that adds the
 *     field carrying the treatment, not before. The merged-result check repeats both refusals, so a row
 *     written by anything that bypassed this contract cannot carry an open close or a switched-off
 *     review either.
 *   - the variance treatment is not writable at all while it is unconfirmed, so the update payload has
 *     no field for it. A settings row cannot supply a statutory treatment.
 *
 * The update is partial: a caller may send any subset of the policy. Consistency (a rate with a
 * basis, no rate with NONE, a date only with a rate) is checked on the merged result, which is the
 * only place both the current policy and the change are visible.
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

/**
 * One code per refusal, with the layer that raises it. The contract raises the first, the third and
 * the fourth; the merged-result check raises the second; the server raises the fifth because only it
 * can see accounting periods.
 */
export const AssemblyCostingSettingsErrorCode = {
  /** Contract, and again on the merged result: the option exists, the measure behind it does not. */
  ASSEMBLY_OVERHEAD_BASIS_UNSUPPORTED: "ASSEMBLY_OVERHEAD_BASIS_UNSUPPORTED",
  /** Merged result: a basis other than NONE needs its rate. */
  ASSEMBLY_COSTING_RATE_REQUIRED: "ASSEMBLY_COSTING_RATE_REQUIRED",
  /** Merged result: NONE applies no rate, so a stored rate would be a policy nobody applies. */
  ASSEMBLY_COSTING_RATE_NOT_ALLOWED: "ASSEMBLY_COSTING_RATE_NOT_ALLOWED",
  /** Merged result: a caller sent an effective date with no rate. A rate cleared without a date
   *  takes its old date with it, so this is only raised when the date itself was sent. */
  ASSEMBLY_COSTING_EFFECTIVE_DATE_WITHOUT_RATE: "ASSEMBLY_COSTING_EFFECTIVE_DATE_WITHOUT_RATE",
  /** Server: a rate that starts inside a closed period would restate it. */
  ASSEMBLY_COSTING_EFFECTIVE_DATE_IN_CLOSED_PERIOD:
    "ASSEMBLY_COSTING_EFFECTIVE_DATE_IN_CLOSED_PERIOD",
  /** Contract, and again on the merged result: explicit review stays on until the treatment is recorded. */
  ASSEMBLY_COSTING_APPROVAL_CANNOT_BE_DISABLED: "ASSEMBLY_COSTING_APPROVAL_CANNOT_BE_DISABLED",
  /** Contract and merged result: the close stays closed until the treatment is recorded. */
  ASSEMBLY_COSTING_CLOSE_UNAVAILABLE_UNTIL_TREATMENT:
    "ASSEMBLY_COSTING_CLOSE_UNAVAILABLE_UNTIL_TREATMENT",
} as const
export type AssemblyCostingSettingsErrorCode =
  (typeof AssemblyCostingSettingsErrorCode)[keyof typeof AssemblyCostingSettingsErrorCode]

/* ---------- schemas ---------- */

/** Whole amounts in minor units, no leading zeros, so "000000000000250" is not a second spelling of 250. */
const rateMinor = z
  .string()
  .trim()
  .regex(/^(0|[1-9]\d{0,14})$/, "Invalid amount")
/**
 * A real calendar date, not just a shape: the pattern accepts 2026-13-45 and 2026-02-31, and a rate
 * effective from a day that does not exist would reach the column. The round trip rejects those.
 */
const isCalendarDate = (value: string): boolean => {
  const [yearPart, monthPart, dayPart] = value.split("-")
  const year = Number(yearPart)
  const month = Number(monthPart)
  const day = Number(dayPart)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (year < 100) parsed.setUTCFullYear(year)
  return (
    parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
  )
}
const effectiveDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date (yyyy-mm-dd)")
  .refine(isCalendarDate, "That date is not on the calendar")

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
 * A partial change to the policy: send only what changes. No `varianceTreatment`, because that value
 * is the accountant's; unknown keys are stripped rather than stored. The refusals below need only the
 * change itself; anything that depends on the current policy is checked by
 * `applyAssemblyCostingSettingsUpdate` on the merged result.
 */
export const UpdateAssemblyCostingSettingsSchema = z
  .object({
    overheadBasis: AssemblyOverheadBasisSchema.optional(),
    overheadRateMinor: rateMinor.nullish(),
    overheadRateEffectiveFrom: effectiveDate.nullish(),
    periodEndCloseEnabled: z.boolean().optional(),
    periodEndRequiresApproval: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.overheadBasis !== undefined && !isAssemblyOverheadBasisSupported(v.overheadBasis)) {
      ctx.addIssue({
        code: "custom",
        path: ["overheadBasis"],
        message:
          "This overhead basis is reserved: the system does not capture that measure yet, so it cannot be applied.",
      })
    }
    if (v.periodEndCloseEnabled === true) {
      ctx.addIssue({
        code: "custom",
        path: ["periodEndCloseEnabled"],
        message:
          "The period-end close cannot be switched on until the accountant records the variance treatment.",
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

export type AssemblyCostingSettingsUpdateResult =
  | { ok: true; value: AssemblyCostingSettings }
  | { ok: false; code: AssemblyCostingSettingsErrorCode; field: string }

/**
 * Applies a validated partial change over the current policy and checks the result as a whole. The
 * treatment is carried over untouched: nothing here can write it.
 */
export const applyAssemblyCostingSettingsUpdate = (
  current: AssemblyCostingSettings,
  input: UpdateAssemblyCostingSettingsInput
): AssemblyCostingSettingsUpdateResult => {
  const merged: AssemblyCostingSettings = {
    overheadBasis: input.overheadBasis ?? current.overheadBasis,
    overheadRateMinor:
      input.overheadRateMinor === undefined ? current.overheadRateMinor : input.overheadRateMinor,
    overheadRateEffectiveFrom:
      input.overheadRateEffectiveFrom === undefined
        ? current.overheadRateEffectiveFrom
        : input.overheadRateEffectiveFrom,
    periodEndCloseEnabled: input.periodEndCloseEnabled ?? current.periodEndCloseEnabled,
    periodEndRequiresApproval: input.periodEndRequiresApproval ?? current.periodEndRequiresApproval,
    varianceTreatment: current.varianceTreatment,
  }

  if (!isAssemblyOverheadBasisSupported(merged.overheadBasis)) {
    return {
      ok: false,
      code: AssemblyCostingSettingsErrorCode.ASSEMBLY_OVERHEAD_BASIS_UNSUPPORTED,
      field: "overheadBasis",
    }
  }
  if (merged.overheadBasis === "NONE" && merged.overheadRateMinor !== null) {
    return {
      ok: false,
      code: AssemblyCostingSettingsErrorCode.ASSEMBLY_COSTING_RATE_NOT_ALLOWED,
      field: "overheadRateMinor",
    }
  }
  if (merged.overheadBasis !== "NONE" && merged.overheadRateMinor === null) {
    return {
      ok: false,
      code: AssemblyCostingSettingsErrorCode.ASSEMBLY_COSTING_RATE_REQUIRED,
      field: "overheadRateMinor",
    }
  }
  // A date with no rate says nothing, and clearing the rate must not leave the old date behind: a
  // caller that clears the rate without mentioning the date gets both cleared in one call, while a
  // caller that sends a date with no rate is refused rather than having its date quietly dropped.
  if (merged.overheadRateMinor === null) {
    if (input.overheadRateEffectiveFrom != null) {
      return {
        ok: false,
        code: AssemblyCostingSettingsErrorCode.ASSEMBLY_COSTING_EFFECTIVE_DATE_WITHOUT_RATE,
        field: "overheadRateEffectiveFrom",
      }
    }
    merged.overheadRateEffectiveFrom = null
  }
  if (merged.periodEndCloseEnabled && merged.varianceTreatment === null) {
    return {
      ok: false,
      code: AssemblyCostingSettingsErrorCode.ASSEMBLY_COSTING_CLOSE_UNAVAILABLE_UNTIL_TREATMENT,
      field: "periodEndCloseEnabled",
    }
  }
  if (!merged.periodEndRequiresApproval && merged.varianceTreatment === null) {
    return {
      ok: false,
      code: AssemblyCostingSettingsErrorCode.ASSEMBLY_COSTING_APPROVAL_CANNOT_BE_DISABLED,
      field: "periodEndRequiresApproval",
    }
  }
  return { ok: true, value: merged }
}
