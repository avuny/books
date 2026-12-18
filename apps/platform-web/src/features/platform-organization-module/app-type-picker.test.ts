import { describe, expect, it } from "vitest"

import {
  appTypeChangeState,
  appTypeErrorKey,
  partitionApplications,
  type ApplicationOption,
} from "./app-type-picker"

const app = (id: string, appTypeId: string | null): ApplicationOption => ({
  id,
  key: id,
  label: { en: id, ar: id },
  appTypeId,
})

describe("partitionApplications", () => {
  it("offers only same-type applications and says why the others are absent", () => {
    const { offered, excluded } = partitionApplications("erp", [
      app("general-business", "erp"),
      app("gym-app", "gym"),
      app("legacy", null),
    ])
    expect(offered.map((a) => a.id)).toEqual(["general-business"])
    expect(excluded).toEqual([
      { application: app("gym-app", "gym"), reason: "otherType" },
      { application: app("legacy", null), reason: "unclassifiedApplication" },
    ])
  })

  it("offers everything to an unclassified organisation", () => {
    const { offered, excluded } = partitionApplications(null, [
      app("general-business", "erp"),
      app("legacy", null),
    ])
    expect(offered).toHaveLength(2)
    expect(excluded).toEqual([])
  })

  it("an app type with no applications offers none and excludes with reasons", () => {
    const { offered, excluded } = partitionApplications("dental", [
      app("general-business", "erp"),
    ])
    expect(offered).toEqual([])
    expect(excluded[0]?.reason).toBe("otherType")
  })
})

describe("appTypeChangeState", () => {
  it("allows setting a type on an unassigned organisation", () => {
    expect(
      appTypeChangeState({
        currentAppTypeId: null,
        nextAppTypeId: "erp",
        hasApplicationAssignment: false,
        canUpdate: true,
      })
    ).toEqual({ allowed: true, reasonKey: null })
  })

  it("refuses changing the type while an application is assigned", () => {
    expect(
      appTypeChangeState({
        currentAppTypeId: "erp",
        nextAppTypeId: "gym",
        hasApplicationAssignment: true,
        canUpdate: true,
      })
    ).toEqual({
      allowed: false,
      reasonKey: "organizations.appType.changeUndefined",
    })
  })

  it("refuses clearing the type while an application is assigned", () => {
    expect(
      appTypeChangeState({
        currentAppTypeId: "erp",
        nextAppTypeId: null,
        hasApplicationAssignment: true,
        canUpdate: true,
      }).allowed
    ).toBe(false)
  })

  it("re-selecting the current type is a no-op, permission still gates", () => {
    expect(
      appTypeChangeState({
        currentAppTypeId: "erp",
        nextAppTypeId: "erp",
        hasApplicationAssignment: true,
        canUpdate: true,
      }).allowed
    ).toBe(true)
    expect(
      appTypeChangeState({
        currentAppTypeId: null,
        nextAppTypeId: "erp",
        hasApplicationAssignment: false,
        canUpdate: false,
      })
    ).toEqual({
      allowed: false,
      reasonKey: "organizations.appType.changeNeedsPermission",
    })
  })
})

describe("appTypeErrorKey", () => {
  it("maps the server refusal codes to words", () => {
    expect(appTypeErrorKey("ORGANIZATION_TYPE_CHANGE_UNDEFINED")).toBe(
      "organizations.appType.changeUndefined"
    )
    expect(appTypeErrorKey("APPLICATION_TYPE_MISMATCH")).toBe(
      "organizations.appType.applicationMismatch"
    )
    expect(appTypeErrorKey("SOMETHING_ELSE")).toBe(
      "organizations.appType.failed"
    )
    expect(appTypeErrorKey(null)).toBe("organizations.appType.failed")
  })
})
