import { describe, expect, it } from "vitest"

import {
  ASSEMBLY_OVERHEAD_BASES_RESERVED,
  ASSEMBLY_OVERHEAD_BASES_SUPPORTED,
  AssemblyCostingSettingsErrorCode,
  DEFAULT_ASSEMBLY_COSTING_SETTINGS,
  UpdateAssemblyCostingSettingsSchema,
  applyAssemblyCostingSettingsUpdate,
  isAssemblyOverheadBasisSupported,
} from "./costing-settings.js"

const units = { overheadBasis: "PRODUCTION_UNITS" as const, overheadRateMinor: "250" }

describe("assembly costing settings contract", () => {
  it("starts with no basis, no rate, no close entry and explicit review", () => {
    expect(DEFAULT_ASSEMBLY_COSTING_SETTINGS).toEqual({
      overheadBasis: "NONE",
      overheadRateMinor: null,
      overheadRateEffectiveFrom: null,
      periodEndCloseEnabled: false,
      periodEndRequiresApproval: true,
      varianceTreatment: null,
    })
  })

  it("supports only the measures the product captures, and reserves the rest", () => {
    expect([...ASSEMBLY_OVERHEAD_BASES_SUPPORTED]).toEqual(["NONE", "PRODUCTION_UNITS"])
    expect([...ASSEMBLY_OVERHEAD_BASES_RESERVED]).toEqual(["MACHINE_HOURS", "LABOUR_HOURS"])
    expect(isAssemblyOverheadBasisSupported("PRODUCTION_UNITS")).toBe(true)
    expect(isAssemblyOverheadBasisSupported("MACHINE_HOURS")).toBe(false)
    expect(isAssemblyOverheadBasisSupported("LABOUR_HOURS")).toBe(false)
  })

  it("refuses a reserved basis instead of storing it", () => {
    for (const basis of ASSEMBLY_OVERHEAD_BASES_RESERVED) {
      const result = UpdateAssemblyCostingSettingsSchema.safeParse({ ...units, overheadBasis: basis })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.path).toEqual(["overheadBasis"])
      }
    }
  })

  it("refuses the close while the treatment is unconfirmed", () => {
    const result = UpdateAssemblyCostingSettingsSchema.safeParse({ periodEndCloseEnabled: true })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["periodEndCloseEnabled"])
    }
  })

  it("keeps explicit review on until the accountant records the treatment", () => {
    const result = UpdateAssemblyCostingSettingsSchema.safeParse({
      periodEndRequiresApproval: false,
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["periodEndRequiresApproval"])
    }
  })

  it("accepts a partial change that only sets the basis and its rate", () => {
    const parsed = UpdateAssemblyCostingSettingsSchema.safeParse(units)
    expect(parsed.success).toBe(true)
    if (!parsed.success) return

    const result = applyAssemblyCostingSettingsUpdate(DEFAULT_ASSEMBLY_COSTING_SETTINGS, parsed.data)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.overheadBasis).toBe("PRODUCTION_UNITS")
      expect(result.value.overheadRateMinor).toBe("250")
      expect(result.value.periodEndRequiresApproval).toBe(true)
    }
  })

  it("checks consistency on the merged policy, not on the change alone", () => {
    const current = {
      ...DEFAULT_ASSEMBLY_COSTING_SETTINGS,
      overheadBasis: "PRODUCTION_UNITS" as const,
      overheadRateMinor: "250",
      overheadRateEffectiveFrom: "2026-01-01",
    }

    // Going back to NONE while the stored rate stays would leave a rate nobody applies.
    const backToNone = UpdateAssemblyCostingSettingsSchema.parse({ overheadBasis: "NONE" })
    const refused = applyAssemblyCostingSettingsUpdate(current, backToNone)
    expect(refused.ok).toBe(false)
    if (!refused.ok) {
      expect(refused.code).toBe(AssemblyCostingSettingsErrorCode.ASSEMBLY_COSTING_RATE_NOT_ALLOWED)
      expect(refused.field).toBe("overheadRateMinor")
    }

    // Clearing it in the same change is accepted.
    const cleared = applyAssemblyCostingSettingsUpdate(
      current,
      UpdateAssemblyCostingSettingsSchema.parse({ overheadBasis: "NONE", overheadRateMinor: null })
    )
    expect(cleared.ok).toBe(true)
    if (cleared.ok) {
      expect(cleared.value.overheadRateMinor).toBeNull()
      // The stored date goes with the rate it belonged to, so turning overhead off is one call.
      expect(cleared.value.overheadRateEffectiveFrom).toBeNull()
    }

    // A date sent with no rate is still refused, rather than quietly dropped along with the rate.
    const dateOnly = applyAssemblyCostingSettingsUpdate(
      current,
      UpdateAssemblyCostingSettingsSchema.parse({
        overheadBasis: "NONE",
        overheadRateMinor: null,
        overheadRateEffectiveFrom: "2026-01-01",
      })
    )
    expect(dateOnly.ok).toBe(false)
    if (!dateOnly.ok) {
      expect(dateOnly.code).toBe(
        AssemblyCostingSettingsErrorCode.ASSEMBLY_COSTING_EFFECTIVE_DATE_WITHOUT_RATE
      )
    }
  })

  it("requires a rate for a basis and refuses one for NONE", () => {
    const missing = applyAssemblyCostingSettingsUpdate(
      DEFAULT_ASSEMBLY_COSTING_SETTINGS,
      UpdateAssemblyCostingSettingsSchema.parse({ overheadBasis: "PRODUCTION_UNITS" })
    )
    expect(missing.ok).toBe(false)
    if (!missing.ok) {
      expect(missing.code).toBe(AssemblyCostingSettingsErrorCode.ASSEMBLY_COSTING_RATE_REQUIRED)
    }

    const surplus = applyAssemblyCostingSettingsUpdate(
      DEFAULT_ASSEMBLY_COSTING_SETTINGS,
      UpdateAssemblyCostingSettingsSchema.parse({ overheadRateMinor: "250" })
    )
    expect(surplus.ok).toBe(false)
    if (!surplus.ok) {
      expect(surplus.code).toBe(AssemblyCostingSettingsErrorCode.ASSEMBLY_COSTING_RATE_NOT_ALLOWED)
    }
  })

  it("refuses an effective date with no rate", () => {
    const result = applyAssemblyCostingSettingsUpdate(
      DEFAULT_ASSEMBLY_COSTING_SETTINGS,
      UpdateAssemblyCostingSettingsSchema.parse({ overheadRateEffectiveFrom: "2026-12-01" })
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe(
        AssemblyCostingSettingsErrorCode.ASSEMBLY_COSTING_EFFECTIVE_DATE_WITHOUT_RATE
      )
      expect(result.field).toBe("overheadRateEffectiveFrom")
    }
  })

  it("refuses a stored switched-off review with no treatment when the policy is re-checked", () => {
    const stored = { ...DEFAULT_ASSEMBLY_COSTING_SETTINGS, periodEndRequiresApproval: false }
    const result = applyAssemblyCostingSettingsUpdate(stored, {})
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe(
        AssemblyCostingSettingsErrorCode.ASSEMBLY_COSTING_APPROVAL_CANNOT_BE_DISABLED
      )
      expect(result.field).toBe("periodEndRequiresApproval")
    }
  })

  it("refuses a stored close with no treatment when the policy is re-checked", () => {
    const stored = { ...DEFAULT_ASSEMBLY_COSTING_SETTINGS, periodEndCloseEnabled: true }
    const result = applyAssemblyCostingSettingsUpdate(stored, {})
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe(
        AssemblyCostingSettingsErrorCode.ASSEMBLY_COSTING_CLOSE_UNAVAILABLE_UNTIL_TREATMENT
      )
    }
  })

  it("is not writable for the variance treatment", () => {
    const result = UpdateAssemblyCostingSettingsSchema.safeParse({
      ...units,
      varianceTreatment: "OVER_AND_UNDER_TO_COGS",
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect("varianceTreatment" in result.data).toBe(false)
    }
  })

  it("never rewrites the treatment when a policy changes", () => {
    const current = {
      ...DEFAULT_ASSEMBLY_COSTING_SETTINGS,
      varianceTreatment: "OVER_TO_COGS_UNDER_PERIOD_EXPENSE" as const,
      periodEndCloseEnabled: true,
    }
    const result = applyAssemblyCostingSettingsUpdate(
      current,
      UpdateAssemblyCostingSettingsSchema.parse(units)
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.varianceTreatment).toBe("OVER_TO_COGS_UNDER_PERIOD_EXPENSE")
      expect(result.value.periodEndCloseEnabled).toBe(true)
    }
  })

  it("refuses a date that is not on the calendar", () => {
    for (const date of ["2026-13-45", "2026-02-31", "2026-02-29", "2026-00-10", "2026-04-31"]) {
      expect(
        UpdateAssemblyCostingSettingsSchema.safeParse({ overheadRateEffectiveFrom: date }).success
      ).toBe(false)
    }
    for (const date of ["2026-12-01", "2028-02-29", "2026-01-31"]) {
      expect(
        UpdateAssemblyCostingSettingsSchema.safeParse({ overheadRateEffectiveFrom: date }).success
      ).toBe(true)
    }
  })

  it("cannot be made to open the close or switch off review from any write", () => {
    for (const payload of [
      { periodEndCloseEnabled: true },
      { periodEndRequiresApproval: false },
      // The treatment is not in the payload, so naming it changes nothing: the switches stay shut.
      { periodEndCloseEnabled: true, varianceTreatment: "OVER_AND_UNDER_TO_COGS" },
    ]) {
      expect(UpdateAssemblyCostingSettingsSchema.safeParse(payload).success).toBe(false)
    }
  })

  it("rejects a second spelling of the same amount", () => {
    for (const rate of ["000000000000250", "0250", "-250", "250.00"]) {
      expect(UpdateAssemblyCostingSettingsSchema.safeParse({ overheadRateMinor: rate }).success).toBe(
        false
      )
    }
    expect(UpdateAssemblyCostingSettingsSchema.safeParse({ overheadRateMinor: "0" }).success).toBe(
      true
    )
  })
})
