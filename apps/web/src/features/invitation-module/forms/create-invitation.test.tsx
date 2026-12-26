import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactNode } from "react"

const state = vi.hoisted(() => ({
  canCreate: true,
  plan: { known: false, allowed: false, pending: false } as {
    known: boolean
    allowed: boolean
    pending: boolean
  },
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

vi.mock("@workspace/ui/blocks/form", () => ({
  useCreateOption: () => ({
    action: (label: string) => ({ label }),
    open: false,
    setOpen: () => {},
    search: "",
    onCreated: () => {},
  }),
}))

vi.mock("../invitation-api", () => ({
  useCreateInvitationMutation: () => ({
    mutateAsync: async () => null,
    isPending: false,
  }),
}))
vi.mock("@/features/role-module/role-api", () => ({
  useRoleOptions: () => ({}),
  useRoleAbilities: () => ({ canCreate: state.canCreate }),
}))
vi.mock("@/features/role-module/lib", () => ({ useRolePlan: () => state.plan }))
vi.mock("@/features/lib/options/use-async-combobox-copy", () => ({
  useAsyncComboboxCopy: () => ({}),
}))
vi.mock("./use-invitation-form-copy", () => ({
  useInvitationFormCopy: () => ({}),
}))

// The form is what receives the "create new role" action; the dialog is what it opens.
vi.mock("./create-invitation-form", () => ({
  CreateInvitationForm: ({
    roleCreateAction,
  }: {
    roleCreateAction?: unknown
  }) => (
    <div data-testid="action">
      {roleCreateAction ? "has-action" : "no-action"}
    </div>
  ),
}))
vi.mock("./create-role-dialog", () => ({
  CreateRoleDialog: () => <div data-testid="role-dialog" />,
}))

import { CreateInvitation } from "./create-invitation"

function render(): string {
  return renderToString((<CreateInvitation orgId="org-1" />) as ReactNode)
}

describe("the invitation form's create-role option (#1956)", () => {
  it("is not offered when the plan has no custom roles, even with create:role", () => {
    state.canCreate = true
    state.plan = { known: true, allowed: false, pending: false }
    const html = render()
    expect(html).toContain("no-action")
    expect(html).not.toContain("role-dialog")
  })

  it("is offered when the plan has custom roles and the caller may create one", () => {
    state.canCreate = true
    state.plan = { known: true, allowed: true, pending: false }
    const html = render()
    expect(html).toContain("has-action")
    expect(html).toContain("role-dialog")
  })

  it("is offered when the plan is unknown, so the option is not hidden on a gap", () => {
    state.canCreate = true
    state.plan = { known: false, allowed: false, pending: false }
    const html = render()
    expect(html).toContain("has-action")
  })

  it("is not offered without create:role, whatever the plan says", () => {
    state.canCreate = false
    state.plan = { known: true, allowed: true, pending: false }
    const html = render()
    expect(html).toContain("no-action")
  })
})
