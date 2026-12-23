import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactNode } from "react"

const state = vi.hoisted(() => ({
  plan: { known: false, allowed: false, pending: false } as {
    known: boolean
    allowed: boolean
    pending: boolean
  },
  role: {
    role: {
      id: "role-1",
      permissions: [
        {
          id: "s1",
          effect: "allow",
          resource: "role",
          action: "read",
          resourceId: "*",
        },
      ],
    } as { id: string; permissions: unknown[] } | null,
    isLoading: false,
    error: null as unknown,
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

vi.mock("../lib", () => ({
  useRolePlan: () => state.plan,
  groupStatementsByResource: (statements: unknown[]) => [
    { resource: "role", entries: statements },
  ],
  usePermissionLabels: () => ({
    getResourceLabel: (r: string) => r,
    getActionLabel: (a: string) => a,
    getEffectLabel: (e: string) => e,
  }),
}))
vi.mock("../role-api", () => ({
  useRole: () => state.role,
}))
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

  it("shows an existing role read-only instead of an editable matrix (#1959)", () => {
    state.plan = { known: true, allowed: false, pending: false }
    const html = renderToString(
      (
        <RoleDialog
          orgId="org-1"
          roleId="role-1"
          open
          onOpenChange={() => {}}
        />
      ) as ReactNode
    )
    expect(html).toContain("update.planLocked.title")
    expect(html).not.toContain("matrix")
  })

  it("draws neither editor on the update branch while the plan answer is pending", () => {
    state.plan = { known: false, allowed: false, pending: true }
    const html = renderToString(
      (
        <RoleDialog
          orgId="org-1"
          roleId="role-1"
          open
          onOpenChange={() => {}}
        />
      ) as ReactNode
    )
    expect(html).not.toContain("matrix")
    expect(html).not.toContain("update.planLocked.title")
  })

  it("shows the loading line while the role read is in flight", () => {
    state.plan = { known: true, allowed: false, pending: false }
    state.role = { role: null, isLoading: true, error: null }
    const html = renderToString(
      (
        <RoleDialog
          orgId="org-1"
          roleId="role-1"
          open
          onOpenChange={() => {}}
        />
      ) as ReactNode
    )
    expect(html).toContain("update.planLocked.loading")
    state.role = {
      role: {
        id: "role-1",
        permissions: [
          {
            id: "s1",
            effect: "allow",
            resource: "role",
            action: "read",
            resourceId: "*",
          },
        ],
      },
      isLoading: false,
      error: null,
    }
  })

  it("says the read failed instead of showing an empty role", () => {
    state.plan = { known: true, allowed: false, pending: false }
    state.role = { role: null, isLoading: false, error: { message: "boom" } }
    const html = renderToString(
      (
        <RoleDialog
          orgId="org-1"
          roleId="role-1"
          open
          onOpenChange={() => {}}
        />
      ) as ReactNode
    )
    expect(html).toContain("alert")
    state.role = {
      role: {
        id: "role-1",
        permissions: [
          {
            id: "s1",
            effect: "allow",
            resource: "role",
            action: "read",
            resourceId: "*",
          },
        ],
      },
      isLoading: false,
      error: null,
    }
  })

  it("still draws the editable update form when the plan has custom roles", () => {
    state.plan = { known: true, allowed: true, pending: false }
    const html = renderToString(
      (
        <RoleDialog
          orgId="org-1"
          roleId="role-1"
          open
          onOpenChange={() => {}}
        />
      ) as ReactNode
    )
    expect(html).toContain("matrix")
    expect(html).not.toContain("update.planLocked.title")
  })
})
