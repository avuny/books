import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"

// The real locale files, so a key renamed on one side fails here rather
// than rendering a raw key in Settings.
import arJson from "../../../../../../packages/contracts/src/operational-branch/locales/ar.json"
import enJson from "../../../../../../packages/contracts/src/operational-branch/locales/en.json"
import { branchFormViewState } from "../lib"
import type { BranchFormMode, BranchFormValues } from "../types"
import { BranchFormView, type BranchFormCopy } from "./branch-form-view"

function copyFrom(messages: typeof enJson): BranchFormCopy {
  const f = messages.form
  return {
    createTitle: f.createTitle,
    editTitle: f.editTitle,
    description: f.description,
    name: f.fields.name,
    code: f.fields.code,
    codeHint: f.fields.codeHint,
    type: f.fields.type,
    typeLabels: {
      store: f.types.store,
      distribution_center: f.types.distributionCenter,
      office: f.types.office,
      showroom: f.types.showroom,
      workshop: f.types.workshop,
      other: f.types.other,
    },
    address: f.fields.address,
    optional: f.optional,
    nameRequired: f.errors.nameRequired,
    codeRequired: f.errors.codeRequired,
    typeInvalid: f.errors.typeInvalid,
    create: f.actions.create,
    save: f.actions.save,
    saving: f.actions.saving,
    cancel: f.actions.cancel,
  }
}

function render(
  messages: typeof enJson,
  mode: BranchFormMode,
  values: BranchFormValues,
  options: {
    dir?: "ltr" | "rtl"
    showErrors?: boolean
    serverErrors?: { code?: string; form?: string }
    submitting?: boolean
    hasSubmit?: boolean
  } = {}
) {
  return renderToString(
    <div dir={options.dir ?? "ltr"}>
      <BranchFormView
        copy={copyFrom(messages)}
        state={branchFormViewState({
          mode,
          values,
          submitting: options.submitting,
          serverErrors: options.serverErrors,
          showErrors: options.showErrors ?? false,
          hasSubmit: options.hasSubmit ?? true,
        })}
        onChange={() => {}}
        onSubmit={() => {}}
        onCancel={() => {}}
      />
    </div>
  )
}

const blank: BranchFormValues = {
  name: "",
  code: "",
  type: "store",
  address: "",
}
const filled: BranchFormValues = {
  name: "Main",
  code: "MAIN",
  type: "distribution_center",
  address: "1 Road",
}

describe("BranchFormView (#665 slice 4)", () => {
  it("renders create fields and all six OD-9 types in English", () => {
    const html = render(enJson, { kind: "create" }, blank)
    expect(html).toContain(enJson.form.createTitle)
    expect(html).toContain(enJson.form.fields.name)
    expect(html).toContain(enJson.form.fields.codeHint)
    for (const label of Object.values(enJson.form.types)) {
      expect(html).toContain(label)
    }
    expect(html).toContain(enJson.form.actions.create)
    // No errors on first paint.
    expect(html).not.toContain(enJson.form.errors.nameRequired)
  })

  it("renders edit mode with initial values and save action", () => {
    const html = render(
      enJson,
      { kind: "edit", branchId: "b-main", initial: filled },
      filled
    )
    expect(html).toContain(enJson.form.editTitle)
    expect(html).toContain('value="Main"')
    expect(html).toContain('value="MAIN"')
    expect(html).toContain(enJson.form.actions.save)
  })

  it("shows required and server errors after a submit attempt", () => {
    const html = render(enJson, { kind: "create" }, blank, {
      showErrors: true,
      serverErrors: { form: "Refused by the server." },
    })
    expect(html).toContain(enJson.form.errors.nameRequired)
    expect(html).toContain(enJson.form.errors.codeRequired)
    expect(html).toContain("Refused by the server.")
    expect(html).toContain('aria-invalid="true"')
  })

  it("renders Arabic RTL from the real ar locale with no English leak", () => {
    const html = render(arJson, { kind: "create" }, blank, {
      dir: "rtl",
      showErrors: true,
    })
    expect(html).toContain(arJson.form.createTitle)
    expect(html).toContain(arJson.form.fields.name)
    expect(html).toContain(arJson.form.types.distributionCenter)
    expect(html).toContain(arJson.form.errors.nameRequired)
    expect(html).toContain(arJson.form.actions.create)
    expect(html).not.toContain(enJson.form.createTitle)
    expect(html).not.toContain(enJson.form.errors.nameRequired)
    expect(html).not.toContain(enJson.form.actions.create)
  })

  it("is truly read-only without a provider submit: fields disabled", () => {
    const html = render(
      enJson,
      { kind: "edit", branchId: "b-main", initial: filled },
      filled,
      {
        hasSubmit: false,
      }
    )
    expect(html).toContain("<fieldset disabled")
    // Every control inside the disabled fieldset is inert, submit too.
    expect(html.match(/disabled/g)?.length).toBeGreaterThanOrEqual(2)
  })

  it("lets a blank form attempt submit so required errors can surface", () => {
    const html = render(enJson, { kind: "create" }, blank)
    expect(html).not.toContain("<fieldset disabled")
    // Submit button carries no disabled attribute while invalid-but-editable.
    const submit = html.match(/<button[^>]*type="submit"[^>]*>/)?.[0] ?? ""
    expect(submit).not.toContain('disabled=""')
  })

  it("disables submit while submitting and names the state", () => {
    const html = render(enJson, { kind: "create" }, filled, {
      submitting: true,
    })
    expect(html).toContain(enJson.form.actions.saving)
    expect(html).toContain("disabled")
  })
})
