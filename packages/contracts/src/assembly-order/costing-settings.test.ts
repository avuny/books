import { describe, expect, it } from "vitest"

import {
  ASSEMBLY_OVERHEAD_BASES_RESERVED,
  ASSEMBLY_OVERHEAD_BASES_SUPPORTED,
  DEFAULT_ASSEMBLY_COSTING_SETTINGS,
  UpdateAssemblyCostingSettingsSchema,
  isAssemblyOverheadBasisSupported,
  mergeAssemblyCostingSettings,
} from "./costing-settings.js"

const valid = {
  overheadBasis: "PRODUCTION_UNITS" as const,
  overheadRateMinor: "250",
  overheadRateEffectiveFrom: "2026-12-01",
}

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
      const result = UpdateAssemblyCostingSettingsSchema.safeParse({ ...valid, overheadBasis: basis })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.path).toEqual(["overheadBasis"])
      }
    }
  })

  it("requires a rate for a basis and refuses one for NONE", () => {
    const missing = UpdateAssemblyCostingSettingsSchema.safeParse({
      overheadBasis: "PRODUCTION_UNITS",
    })
    expect(missing.success).toBe(false)

    const surplus = UpdateAssemblyCostingSettingsSchema.safeParse({
      overheadBasis: "NONE",
      overheadRateMinor: "250",
    })
    expect(surplus.success).toBe(false)
    if (!surplus.success) {
      expect(surplus.error.issues[0]?.path).toEqual(["overheadRateMinor"])
    }
  })

  it("refuses an effective date with no rate", () => {
    const result = UpdateAssemblyCostingSettingsSchema.safeParse({
      overheadBasis: "NONE",
      overheadRateEffectiveFrom: "2026-12-01",
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["overheadRateEffectiveFrom"])
    }
  })

  it("keeps explicit review on until the accountant records the treatment", () => {
    const result = UpdateAssemblyCostingSettingsSchema.safeParse({
      ...valid,
      periodEndRequiresApproval: false,
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["periodEndRequiresApproval"])
    }
  })

  it("accepts a supported basis with its rate and date", () => {
    const result = UpdateAssemblyCostingSettingsSchema.safeParse(valid)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.overheadBasis).toBe("PRODUCTION_UNITS")
      expect(result.data.overheadRateMinor).toBe("250")
    }
  })

  it("is not writable for the variance treatment", () => {
    const result = UpdateAssemblyCostingSettingsSchema.safeParse({
      ...valid,
      varianceTreatment: "OVER_AND_UNDER_TO_COGS",
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect("varianceTreatment" in result.data).toBe(false)
    }
  })

  it("merges over the current policy and never rewrites the treatment", () => {
    const current = {
      ...DEFAULT_ASSEMBLY_COSTING_SETTINGS,
      varianceTreatment: "OVER_TO_COGS_UNDER_PERIOD_EXPENSE" as const,
      periodEndCloseEnabled: true,
    }
    const parsed = UpdateAssemblyCostingSettingsSchema.parse(valid)
    const next = mergeAssemblyCostingSettings(current, parsed)
    expect(next.overheadBasis).toBe("PRODUCTION_UNITS")
    expect(next.overheadRateMinor).toBe("250")
    expect(next.periodEndCloseEnabled).toBe(true)
    expect(next.varianceTreatment).toBe("OVER_TO_COGS_UNDER_PERIOD_EXPENSE")

    const cleared = mergeAssemblyCostingSettings(next, { overheadBasis: "NONE" })
    expect(cleared.overheadRateMinor).toBeNull()
    expect(cleared.overheadRateEffectiveFrom).toBeNull()
  })
})
