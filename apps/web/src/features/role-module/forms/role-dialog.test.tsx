import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactNode } from "react"

const state = vi.hoisted(() => ({
  plan: { known: false, allowed: false, pending: false } as {
    known: boolean
    allowed: boolean
    pending: boolean
  },
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

// The dialog is a base-ui control; what this test is about is what it puts inside.
vi.mock("@workspace/ui/components/dialog", () => ({
  Dialog: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  DialogContent: ({ children }: { children?: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogHeader: ({ children }: { children?: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogTitle: ({ children }: { children?: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogDescription: ({ children }: { children?: ReactNode }) => (
    <div>{children}</div>
  ),
}))

vi.mock("../lib", () => ({ useRolePlan: () => state.plan }))
vi.mock("./create-role", () => ({
  CreateRole: () => <div data-testid="matrix">matrix</div>,
}))
vi.mock("./update-role", () => ({
  UpdateRole: () => <div data-testid="matrix">matrix</div>,
}))

import { RoleDialog } from "./role-dialog"

function render(): string {
  return renderToString(
    (<RoleDialog orgId="org-1" open onOpenChange={() => {}} />) as ReactNode
  )
}

describe("RoleDialog create branch and the plan's entitlement (#1956)", () => {
  it("does not draw the permission matrix when the plan has no custom roles", () => {
    state.plan = { known: true, allowed: false, pending: false }
    const html = render()
    expect(html).toContain("create.planUnavailable.title")
    expect(html).not.toContain("matrix")
  })

  it("draws the matrix when the plan has custom roles", () => {
    state.plan = { known: true, allowed: true, pending: false }
    const html = render()
    expect(html).toContain("matrix")
    expect(html).not.toContain("create.planUnavailable.title")
  })

  it("draws the matrix when the plan is unknown, so a working control is never hidden", () => {
    // The caller holds create:role but cannot read the organization's features: the permission
    // check stays the only answer rather than an unknown being read as "no".
    state.plan = { known: false, allowed: false, pending: false }
    const html = render()
    expect(html).toContain("matrix")
  })

  it("draws neither while the plan answer is on its way", () => {
    state.plan = { known: false, allowed: false, pending: true }
    const html = render()
    expect(html).not.toContain("matrix")
    expect(html).not.toContain("create.planUnavailable.title")
  })

  it("leaves the update branch alone (#1959 owns that surface)", () => {
    state.plan = { known: true, allowed: false, pending: false }
    const html = renderToString(
      (<RoleDialog orgId="org-1" roleId="role-1" open onOpenChange={() => {}} />) as ReactNode
    )
    expect(html).toContain("matrix")
  })
})
