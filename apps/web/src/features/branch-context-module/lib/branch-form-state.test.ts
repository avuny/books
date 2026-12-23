import { describe, expect, it } from "vitest"

import {
  branchFormViewState,
  initialBranchFormValues,
  trimmedBranchFormValues,
  validateBranchForm,
} from "./branch-form-state"
import type { BranchFormValues } from "../types"

const valid: BranchFormValues = {
  name: "Main",
  code: "MAIN",
  type: "store",
  address: "",
}

describe("branch form state (#665 slice 4)", () => {
  it("starts create blank with a descriptive default type, edit from initial", () => {
    expect(initialBranchFormValues({ kind: "create" })).toEqual({
      name: "",
      code: "",
      type: "store",
      address: "",
    })
    expect(
      initialBranchFormValues({ kind: "edit", branchId: "b1", initial: valid })
    ).toEqual(valid)
  })

  it("requires name and code, whitespace does not count", () => {
    expect(validateBranchForm(valid)).toEqual({})
    expect(validateBranchForm({ ...valid, name: "  ", code: "" })).toEqual({
      name: { kind: "required" },
      code: { kind: "required" },
    })
  })

  it("flags a type outside the OD-9 enum, invents no other rules", () => {
    expect(
      validateBranchForm({
        ...valid,
        // A provider handing back an unknown type must surface, not coerce.
        type: "warehouse" as BranchFormValues["type"],
      })
    ).toEqual({ type: { kind: "invalid-type" } })
    // Code format is the B1 contract's rule, not this seam's.
    expect(validateBranchForm({ ...valid, code: "main branch!" })).toEqual({})
  })

  it("hides errors until a submit attempt, then merges server errors", () => {
    const base = {
      mode: { kind: "create" } as const,
      values: { ...valid, name: "" },
      serverErrors: { code: "Code already used.", form: "Refused." },
      hasSubmit: true,
    }
    const before = branchFormViewState({ ...base, showErrors: false })
    expect(before.fieldErrors).toEqual({})
    expect(before.formError).toBeUndefined()
    expect(before.canSubmit).toBe(false)

    const after = branchFormViewState({ ...base, showErrors: true })
    expect(after.fieldErrors).toEqual({
      name: { kind: "required" },
      code: { kind: "server", message: "Code already used." },
    })
    expect(after.formError).toBe("Refused.")
  })

  it("local error wins over a stale server error on the same field", () => {
    const state = branchFormViewState({
      mode: { kind: "create" },
      values: { ...valid, code: "" },
      serverErrors: { code: "Code already used." },
      showErrors: true,
      hasSubmit: true,
    })
    expect(state.fieldErrors.code).toEqual({ kind: "required" })
  })

  it("cannot submit while submitting or without a provider submit", () => {
    const base = {
      mode: { kind: "create" } as const,
      values: valid,
      showErrors: false,
    }
    expect(branchFormViewState({ ...base, hasSubmit: true }).canSubmit).toBe(
      true
    )
    expect(
      branchFormViewState({ ...base, hasSubmit: true, submitting: true })
        .canSubmit
    ).toBe(false)
    expect(branchFormViewState({ ...base, hasSubmit: false }).canSubmit).toBe(
      false
    )
    // Read-only is the field-disabling state, distinct from validity.
    expect(branchFormViewState({ ...base, hasSubmit: true }).readOnly).toBe(
      false
    )
    expect(branchFormViewState({ ...base, hasSubmit: false }).readOnly).toBe(
      true
    )
    expect(
      branchFormViewState({ ...base, hasSubmit: true, submitting: true })
        .readOnly
    ).toBe(true)
  })

  it("trims values as sent", () => {
    expect(
      trimmedBranchFormValues({
        name: " Main ",
        code: " MAIN ",
        type: "office",
        address: " 1 Road ",
      })
    ).toEqual({ name: "Main", code: "MAIN", type: "office", address: "1 Road" })
  })
})
