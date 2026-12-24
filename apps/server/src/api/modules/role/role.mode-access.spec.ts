import { describe, expect, it } from "vitest"
import {
  APP_MODES,
  ROLE_MAX_STATEMENTS,
  type PermissionStatement,
} from "@avuny/contracts"
import {
  formatModeAccessPlan,
  planModeAccessBackfill,
  type RoleWithStatements,
} from "./role.mode-access.js"

const st = (
  resource: string,
  action: string,
  resourceId = "*",
  effect: "allow" | "deny" = "allow"
): PermissionStatement =>
  ({ effect, resource, action, resourceId }) as PermissionStatement

const role = (
  name: string,
  statements: PermissionStatement[],
  orgId: string | null = "org-1",
  // Default fixture: the organization is assigned every registry mode, so the cases
  // below that are not about the catalog plan exactly as they did before #625 slice 3.
  assignedModeIds: readonly string[] | null = APP_MODES.map((m) => m.id)
): RoleWithStatements => ({
  roleId: `role-${name}`,
  name,
  orgId,
  statements,
  // null models a caller that never loaded the catalog: the field stays absent.
  assignedModeIds: assignedModeIds ?? undefined,
})

/** A collection-level grant that opens the inventory workspace today. */
const readItem = st("item", "read")

describe("custom-role mode-access backfill plan (SPEC 4.8)", () => {
  it("grants exactly the modes a role reaches today, as explicit scoped allows", () => {
    const plan = planModeAccessBackfill([role("Warehouse", [readItem])])
    expect(plan.rolesChanged).toBe(1)
    expect(plan.roles[0]!.modes).toEqual(["inventory"])
    expect(plan.roles[0]!.additions).toEqual([
      {
        effect: "allow",
        resource: "mode",
        action: "access",
        resourceId: "inventory",
      },
    ])
  })

  it("is idempotent: a role that already holds the grant needs nothing", () => {
    const first = planModeAccessBackfill([role("Warehouse", [readItem])])
    const withGrant = [readItem, ...first.roles[0]!.additions]
    const second = planModeAccessBackfill([role("Warehouse", withGrant)])
    expect(second.rolesChanged).toBe(0)
    expect(second.totalAdditions).toBe(0)
  })

  it("never adds a redundant grant to a role with wildcard mode access", () => {
    const plan = planModeAccessBackfill([
      role("Everything", [readItem, st("mode", "access", "*")]),
    ])
    expect(plan.rolesChanged).toBe(0)
    expect(plan.roles[0]!.notes[0]).toMatch(/wildcard/)
  })

  it("respects an existing deny for a mode, and for every mode", () => {
    const scopedDeny = planModeAccessBackfill([
      role("NoInventory", [
        readItem,
        st("mode", "access", "inventory", "deny"),
      ]),
    ])
    expect(scopedDeny.rolesChanged).toBe(0)

    const wildcardDeny = planModeAccessBackfill([
      role("NoModes", [readItem, st("mode", "access", "*", "deny")]),
    ])
    expect(wildcardDeny.rolesChanged).toBe(0)
  })

  it("never infers POS, and never grants a planned or unreleased mode", () => {
    // read:sales-invoice opens the sales workspace, not the POS workspace
    const plan = planModeAccessBackfill([
      role("Cashier", [st("sales_invoice", "read")]),
    ])
    const modes = plan.roles[0]!.modes
    expect(modes).toContain("sales")
    expect(modes).not.toContain("pos")
    for (const id of modes) {
      const mode = APP_MODES.find((m) => m.id === id)!
      expect(mode.status).not.toBe("planned")
      expect(mode.destinations.some((d) => d.ready.web)).toBe(true)
    }
  })

  it("leaves system roles alone: seed:roles owns them", () => {
    const plan = planModeAccessBackfill([role("Viewer", [readItem], null)])
    expect(plan.rolesChanged).toBe(0)
    expect(plan.roles[0]!.notes[0]).toMatch(/system role/)
  })

  it("refuses to write a role that would exceed ROLE_MAX_STATEMENTS", () => {
    const filler: PermissionStatement[] = []
    for (let i = 0; i < ROLE_MAX_STATEMENTS; i++) filler.push(readItem)
    const plan = planModeAccessBackfill([role("Huge", filler)])
    expect(plan.capExceeded).toBe(true)
    expect(plan.roles[0]!.capExceeded).toBe(true)
    expect(plan.roles[0]!.additions).toEqual([])
    expect(formatModeAccessPlan(plan)).toMatch(/BLOCKED/)
  })

  /**
   * #735 criterion 7, the boundary itself: the cap is on the statements the role would END UP with,
   * so landing exactly on it is allowed and one over is refused — and a refused role comes back with
   * no additions at all, so a half-migrated role cannot happen.
   */
  it("allows a role that lands exactly on ROLE_MAX_STATEMENTS and refuses one statement more", () => {
    const filler = (n: number): PermissionStatement[] =>
      Array.from({ length: n }, (_, i) => ({
        effect: "allow" as const,
        resource: "item" as const,
        action: "read" as const,
        resourceId: `item-${i}`,
      }))
    // One statement short of the cap, with exactly one mode to add: the result lands on the cap.
    const atCap = role("AtCap", [...filler(ROLE_MAX_STATEMENTS - 2), readItem])
    expect(atCap.statements).toHaveLength(ROLE_MAX_STATEMENTS - 1)
    const atPlan = planModeAccessBackfill([atCap])
    expect(atPlan.roles[0]!.additions).toHaveLength(1)
    expect(atCap.statements.length + atPlan.roles[0]!.additions.length).toBe(
      ROLE_MAX_STATEMENTS
    )
    expect(atPlan.roles[0]!.capExceeded).toBe(false)
    expect(atPlan.capExceeded).toBe(false)

    // Already at the cap: the same single addition would go over it, so nothing is planned.
    const overPlan = planModeAccessBackfill([
      role("Over", [...filler(ROLE_MAX_STATEMENTS - 1), readItem]),
    ])
    expect(overPlan.roles[0]!.additions).toEqual([])
    expect(overPlan.roles[0]!.capExceeded).toBe(true)
    expect(overPlan.capExceeded).toBe(true)
  })

  /**
   * #735 criterion 7, idempotency without a database: applying the plan's own additions and planning
   * again must find nothing to do. That is the property a second run of the backfill relies on.
   */
  it("is idempotent: re-planning the applied result adds nothing", () => {
    const start = [readItem, st("mode", "access", "sales")]
    const first = planModeAccessBackfill([role("Custom", start)])
    expect(first.roles[0]!.additions.length).toBeGreaterThan(0)

    const applied = [...start, ...first.roles[0]!.additions]
    const second = planModeAccessBackfill([role("Custom", applied)])
    expect(second.roles[0]!.additions).toEqual([])
    expect(second.rolesChanged).toBe(0)
    expect(second.totalAdditions).toBe(0)
    expect(second.capExceeded).toBe(false)
  })

  it("keeps every existing statement as it was and only appends", () => {
    const existing = [readItem, st("mode", "access", "sales")]
    const plan = planModeAccessBackfill([role("Mixed", existing)])
    expect(plan.roles[0]!.additions).toEqual([
      {
        effect: "allow",
        resource: "mode",
        action: "access",
        resourceId: "inventory",
      },
    ])
    // the planner never returns edits to existing statements
    expect(Object.keys(plan.roles[0]!)).not.toContain("removals")
  })

  /**
   * #625 slice 3 (G5-2): the migration path must not write a new grant for a mode the
   * role's organization is not assigned — the save path already rejects that (BA-D10),
   * and a pre-grant would silently take effect if the application were assigned later.
   */
  it("does not grant a reachable mode outside the organization's assigned catalog", () => {
    const plan = planModeAccessBackfill([
      role("Warehouse", [readItem], "org-1", ["sales"]),
    ])
    expect(plan.rolesChanged).toBe(0)
    expect(plan.roles[0]!.additions).toEqual([])
    expect(plan.roles[0]!.notes).toEqual([
      "inventory: not in the organization's assigned catalog, left ungranted",
    ])
    expect(formatModeAccessPlan(plan)).toMatch(/assigned catalog/)
  })

  it("still grants a reachable mode that is in the assigned catalog", () => {
    const plan = planModeAccessBackfill([
      role("Warehouse", [readItem, st("sales_invoice", "read")], "org-1", [
        "inventory",
      ]),
    ])
    expect(plan.roles[0]!.modes).toEqual(["inventory"])
    expect(plan.roles[0]!.notes).toEqual([
      "sales: not in the organization's assigned catalog, left ungranted",
    ])
  })

  it("grants nothing for an empty or unknown assigned catalog", () => {
    const empty = planModeAccessBackfill([
      role("Warehouse", [readItem], "org-1", []),
    ])
    expect(empty.rolesChanged).toBe(0)
    expect(empty.roles[0]!.notes[0]).toMatch(/assigned catalog/)

    const unknown = planModeAccessBackfill([
      role("Warehouse", [readItem], "org-1", null),
    ])
    expect(unknown.rolesChanged).toBe(0)
    expect(unknown.roles[0]!.additions).toEqual([])
  })

  it("leaves a historical grant for an unassigned mode exactly as it was", () => {
    const plan = planModeAccessBackfill([
      role(
        "Legacy",
        [readItem, st("mode", "access", "inventory")],
        "org-1",
        []
      ),
    ])
    expect(plan.rolesChanged).toBe(0)
    expect(plan.roles[0]!.additions).toEqual([])
    expect(plan.roles[0]!.notes).toEqual([])
  })

  it("handles several roles independently in one pass", () => {
    const plan = planModeAccessBackfill([
      role("Warehouse", [readItem]),
      role("Sales desk", [st("sales_order", "read")]),
      role("Nothing", [st("organization", "read")]),
    ])
    expect(plan.rolesChanged).toBe(2)
    expect(plan.rolesUnchanged).toBe(1)
    expect(plan.totalAdditions).toBe(2)
  })
})
