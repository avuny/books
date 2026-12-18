import { describe, expect, it } from "vitest"
import {
  resolveBaMode,
  type BaFallbackAssignment,
} from "./business-application-fallback.js"

const mode = (key: string, order: number, auth: number, isDefault = false) => ({
  key,
  sortOrder: order,
  authorizedDestinations: auth,
  isDefault,
})

const general: BaFallbackAssignment = {
  applicationKey: "general-business",
  isPrimary: true,
  modes: [mode("sales", 1, 3, true), mode("inventory", 2, 2)],
}
const gym: BaFallbackAssignment = {
  applicationKey: "gym",
  isPrimary: false,
  modes: [mode("members", 1, 4, true), mode("classes", 2, 1)],
}

describe("resolveBaMode (SPEC section 7 fallback)", () => {
  it("keeps a valid selection, in any assigned application", () => {
    expect(
      resolveBaMode([general, gym], {
        applicationKey: "gym",
        modeKey: "classes",
      })
    ).toEqual({ kind: "selected", applicationKey: "gym", modeKey: "classes" })
  })

  it("falls back to the primary default when the selected mode disappeared", () => {
    expect(
      resolveBaMode([general, gym], { applicationKey: "gym", modeKey: "gone" })
    ).toEqual({
      kind: "primary-fallback",
      applicationKey: "general-business",
      modeKey: "sales",
    })
  })

  it("falls back when the selected application was removed from the organization", () => {
    expect(
      resolveBaMode([general], { applicationKey: "gym", modeKey: "members" })
    ).toMatchObject({ kind: "primary-fallback", modeKey: "sales" })
  })

  it("treats an unauthorized selected mode as unavailable", () => {
    const noClasses = {
      ...gym,
      modes: [mode("members", 1, 4, true), mode("classes", 2, 0)],
    }
    expect(
      resolveBaMode([general, noClasses], {
        applicationKey: "gym",
        modeKey: "classes",
      })
    ).toMatchObject({ kind: "primary-fallback" })
  })

  it("picks the first deterministic usable mode when the primary default is inaccessible", () => {
    const locked = {
      ...general,
      modes: [mode("sales", 1, 0, true), mode("inventory", 2, 2)],
    }
    expect(resolveBaMode([gym, locked])).toEqual({
      kind: "first-authorized",
      applicationKey: "general-business",
      modeKey: "inventory",
    })
  })

  it("moves to another application when the primary has nothing usable", () => {
    const empty = {
      ...general,
      modes: [mode("sales", 1, 0, true), mode("inventory", 2, 0)],
    }
    expect(resolveBaMode([empty, gym])).toEqual({
      kind: "first-authorized",
      applicationKey: "gym",
      modeKey: "members",
    })
  })

  it("is independent of input order", () => {
    const empty = { ...general, modes: [mode("sales", 1, 0, true)] }
    const a = resolveBaMode([empty, gym])
    const b = resolveBaMode([gym, empty])
    expect(a).toEqual(b)
  })

  it("returns none, never forcing access, when nothing is authorized", () => {
    const dead = (x: BaFallbackAssignment) => ({
      ...x,
      modes: x.modes.map((m) => ({ ...m, authorizedDestinations: 0 })),
    })
    expect(resolveBaMode([dead(general), dead(gym)])).toEqual({ kind: "none" })
    expect(resolveBaMode([])).toEqual({ kind: "none" })
  })

  it("never falls back to POS while another usable mode exists (#622 slice 4)", () => {
    const posFirst: BaFallbackAssignment = {
      applicationKey: "general-business",
      isPrimary: true,
      modes: [mode("pos", 1, 3, true), mode("sales", 2, 2)],
    }
    expect(resolveBaMode([posFirst])).toMatchObject({ modeKey: "sales" })
    expect(resolveBaMode([posFirst], { applicationKey: "general-business", modeKey: "gone" })).toMatchObject({ modeKey: "sales" })
    // Explicit POS selection is honoured; POS-only still resolves.
    expect(resolveBaMode([posFirst], { applicationKey: "general-business", modeKey: "pos" })).toEqual({ kind: "selected", applicationKey: "general-business", modeKey: "pos" })
    const posOnly: BaFallbackAssignment = { applicationKey: "till", isPrimary: true, modes: [mode("pos", 1, 3, true)] }
    expect(resolveBaMode([posOnly])).toMatchObject({ modeKey: "pos" })
  })
})
