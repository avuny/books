import { describe, expect, it } from "vitest"

import {
  describeSensitiveField,
  getEmployeeDisplayName,
  isMaskedSentinel,
} from "./employee-preview"

describe("getEmployeeDisplayName", () => {
  it("joins the Latin first and last name", () => {
    expect(
      getEmployeeDisplayName({
        firstNameEn: "Jane",
        lastNameEn: "Smith",
        firstNameAr: null,
        lastNameAr: null,
        code: "HR-EMP-000001",
      }),
    ).toBe("Jane Smith")
  })

  it("falls back to the Arabic name when no Latin name is set", () => {
    expect(
      getEmployeeDisplayName({
        firstNameEn: "",
        lastNameEn: "",
        firstNameAr: "جين",
        lastNameAr: "سميث",
        code: "HR-EMP-000001",
      }),
    ).toBe("جين سميث")
  })

  it("falls back to the employee code when no name is set", () => {
    expect(
      getEmployeeDisplayName({
        firstNameEn: null,
        lastNameEn: null,
        firstNameAr: null,
        lastNameAr: null,
        code: "HR-EMP-000001",
      }),
    ).toBe("HR-EMP-000001")
  })
})

describe("isMaskedSentinel", () => {
  it("recognizes bullet and asterisk runs as masked", () => {
    expect(isMaskedSentinel("••••••")).toBe(true)
    expect(isMaskedSentinel("********")).toBe(true)
  })

  it("does not flag real values, blanks or null", () => {
    expect(isMaskedSentinel("12345678901234")).toBe(false)
    expect(isMaskedSentinel("")).toBe(false)
    expect(isMaskedSentinel(null)).toBe(false)
    expect(isMaskedSentinel(undefined)).toBe(false)
  })
})

describe("describeSensitiveField", () => {
  const maskedLabel = "Restricted"
  const emptyLabel = "—"

  it("shows the value when the caller may read sensitive data", () => {
    expect(
      describeSensitiveField({
        value: "12345678901234",
        canReadSensitive: true,
        maskedLabel,
        emptyLabel,
      }),
    ).toEqual({ display: "12345678901234", masked: false })
  })

  it("shows the empty label when the caller may read but nothing is set", () => {
    expect(
      describeSensitiveField({
        value: null,
        canReadSensitive: true,
        maskedLabel,
        emptyLabel,
      }),
    ).toEqual({ display: "—", masked: false })
  })

  it("shows the lock label and never the value without read_sensitive", () => {
    expect(
      describeSensitiveField({
        value: "12345678901234",
        canReadSensitive: false,
        maskedLabel,
        emptyLabel,
      }),
    ).toEqual({ display: "Restricted", masked: true })
  })

  it("shows the lock label without read_sensitive even when the value is unset", () => {
    expect(
      describeSensitiveField({
        value: null,
        canReadSensitive: false,
        maskedLabel,
        emptyLabel,
      }),
    ).toEqual({ display: "Restricted", masked: true })
  })

  it("treats a masked sentinel as masked even with read_sensitive", () => {
    expect(
      describeSensitiveField({
        value: "••••••",
        canReadSensitive: true,
        maskedLabel,
        emptyLabel,
      }),
    ).toEqual({ display: "Restricted", masked: true })
  })
})
