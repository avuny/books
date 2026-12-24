// Pure derivation for the create/edit branch form seam (#665 slice 4).
import type {
  BranchFormField,
  BranchFormMode,
  BranchFormServerErrors,
  BranchFormValues,
  BranchType,
} from "../types"

/** OD-9 closed descriptive enum, in display order. */
export const BRANCH_TYPES: readonly BranchType[] = [
  "store",
  "distribution_center",
  "office",
  "showroom",
  "workshop",
  "other",
]

export type BranchFormFieldError =
  | { kind: "required" }
  | { kind: "invalid-type" }
  /** Already localized by the provider/server; rendered verbatim. */
  | { kind: "server"; message: string }

export type BranchFormViewState = {
  mode: "create" | "edit"
  values: BranchFormValues
  /** Only populated once errors are shown (after a submit attempt). */
  fieldErrors: Partial<Record<BranchFormField, BranchFormFieldError>>
  formError?: string
  submitting: boolean
  /** No provider submit, or a submit is in flight: fields are disabled. */
  readOnly: boolean
  /** Values are valid and a submit would reach the provider. */
  canSubmit: boolean
}

export function initialBranchFormValues(
  mode: BranchFormMode
): BranchFormValues {
  return mode.kind === "edit"
    ? { ...mode.initial }
    : { name: "", code: "", type: "store", address: "" }
}

/**
 * Required-field validation only. Code format, uniqueness and length rules
 * belong to the B1 (#658) contract, which has not landed — inventing them
 * here would guess a contract; they arrive back as server errors instead.
 */
export function validateBranchForm(
  values: BranchFormValues
): Partial<Record<BranchFormField, BranchFormFieldError>> {
  const errors: Partial<Record<BranchFormField, BranchFormFieldError>> = {}
  if (values.name.trim() === "") errors.name = { kind: "required" }
  if (values.code.trim() === "") errors.code = { kind: "required" }
  if (!BRANCH_TYPES.includes(values.type)) {
    errors.type = { kind: "invalid-type" }
  }
  return errors
}

export function branchFormViewState(input: {
  mode: BranchFormMode
  values: BranchFormValues
  submitting?: boolean
  serverErrors?: BranchFormServerErrors
  /** Errors render only after a submit attempt, never on first paint. */
  showErrors: boolean
  /** False when the provider has no submit — the form is read-only. */
  hasSubmit: boolean
}): BranchFormViewState {
  const local = validateBranchForm(input.values)
  const fieldErrors: BranchFormViewState["fieldErrors"] = {}
  if (input.showErrors) {
    for (const field of ["name", "code", "type", "address"] as const) {
      const server = input.serverErrors?.[field]
      // A local required/invalid error wins: it is about what is on screen
      // now, the server error is about what was last sent.
      if (local[field]) fieldErrors[field] = local[field]
      else if (server) fieldErrors[field] = { kind: "server", message: server }
    }
  }
  return {
    mode: input.mode.kind,
    values: input.values,
    fieldErrors,
    formError: input.showErrors ? input.serverErrors?.form : undefined,
    submitting: input.submitting ?? false,
    readOnly: !input.hasSubmit || (input.submitting ?? false),
    canSubmit:
      input.hasSubmit && !input.submitting && Object.keys(local).length === 0,
  }
}

/** Values as sent: surrounding whitespace is not part of a name or code. */
export function trimmedBranchFormValues(
  values: BranchFormValues
): BranchFormValues {
  return {
    name: values.name.trim(),
    code: values.code.trim(),
    type: values.type,
    address: values.address.trim(),
  }
}
