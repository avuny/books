import { describe, expect, it, vi } from "vitest"
import {
  canAccess,
  DASHBOARD_WIDGETS,
  type DashboardWidgetSpec,
  parsePermissionKey,
  type PermissionKey,
  type PermissionStatement,
} from "@avuny/contracts"
import {
  createDashboardService,
  type WidgetHandler,
} from "./dashboard.service.js"
import { validateRange } from "./dashboard.range.js"

type Statement = PermissionStatement
const allow = (key: string, resourceId = "*"): Statement => {
  const [action, resource] = key.split(":")
  return {
    effect: "allow",
    action: action!,
    resource: resource!.replaceAll("-", "_"),
    resourceId,
  } as Statement
}
const deny = (key: string): Statement => ({ ...allow(key), effect: "deny" })

const ORG = "org-a"
const stateEnabled = {
  core: "enabled",
  accounting: "enabled",
  sales: "enabled",
  purchasing: "enabled",
  inventory: "enabled",
  // HR reports widgets (#476) are product hr_reports and require
  // their source modules (hr_core / hr_attendance+hr_leave / hr_leave);
  // "all modules enabled" must include all four or the owner
  // layout omits the HR widgets.
  hr_reports: "enabled",
  hr_core: "enabled",
  hr_attendance: "enabled",
  hr_leave: "enabled",
} as const

interface Person {
  type: "owner" | "managed" | "portal" | "none"
  statements?: Statement[]
}

function build(
  people: Record<string, Person>,
  states: Record<string, string> = stateEnabled,
  registry: readonly DashboardWidgetSpec[] = DASHBOARD_WIDGETS
) {
  const handler: WidgetHandler = vi.fn(async () => ({
    success: true as const,
    data: { value: "1" },
  }))
  const handlers = Object.fromEntries(registry.map((w) => [w.id, handler]))
  const service = createDashboardService({
    repository: {
      isOrgMember: async (orgId, userId) =>
        orgId === ORG &&
        ["owner", "managed"].includes(people[userId]?.type ?? "none"),
      getModuleStates: async () => states as never,
      getOrgSettings: async () => ({ currency: "EGP", timezone: "Africa/Cairo" }),
    },
    checker: {
      check: async ({ userId }, key, { orgId }) => {
        const p = people[userId]
        if (!p || orgId !== ORG) return false
        if (p.type === "owner") return true
        if (p.type !== "managed") return false
        const { action, resource } = parsePermissionKey(key)
        return canAccess(
          {
            kind: "member",
            orgUserId: userId,
            statements: p.statements ?? [],
            onlySystemRoles: false,
          },
          { action, resource }
        )
      },
    },
    handlers,
    registry,
  })
  return { service, handler }
}

const query = { range: "this_month" as const, compare: true }
const layoutIds = async (
  s: ReturnType<typeof build>["service"],
  userId: string
) => {
  const r = await s.getLayout(userId, ORG)
  if (!r.success) throw new Error(r.error)
  return r.data.widgets.map((w) => w.id)
}

describe("dashboard service: membership (AC1)", () => {
  const { service } = build({
    owner: { type: "owner" },
    portal: { type: "portal" },
  })
  it.each(["portal", "stranger"])(
    "%s gets 403 on layout and widget",
    async (user) => {
      const layout = await service.getLayout(user, ORG)
      expect(layout).toMatchObject({
        success: false,
        error: "ROLE_PERMISSION_DENIED",
      })
      const widget = await service.getWidget(user, ORG, "income", query)
      expect(widget).toMatchObject({
        success: false,
        error: "ROLE_PERMISSION_DENIED",
      })
      // an unknown id must not reveal anything to a non member either
      const unknown = await service.getWidget(user, ORG, "nope", query)
      expect(unknown).toMatchObject({
        success: false,
        error: "ROLE_PERMISSION_DENIED",
      })
    }
  )
  it("owner sees every widget with a handler when all modules are enabled", async () => {
    expect(await layoutIds(service, "owner")).toEqual(
      DASHBOARD_WIDGETS.map((w) => w.id)
    )
  })
  it("a member of org A gets nothing from org B (AC8, membership part)", async () => {
    expect(await service.getLayout("owner", "org-b")).toMatchObject({
      success: false,
    })
  })
})

describe("dashboard service: role shapes (AC2, AC3, AC6)", () => {
  const { service, handler } = build({
    clerk: {
      type: "managed",
      statements: [
        allow("read:sales-invoice"),
        allow("read:customer"),
        // The sales KPI is a money figure since #1182.
        allow("read_financial:accounting"),
      ],
    },
    warehouse: {
      type: "managed",
      statements: [allow("read:item"), allow("read:stock-movement")],
    },
    itemOnly: { type: "managed", statements: [allow("read:item")] },
    accountant: {
      type: "managed",
      statements: [allow("read:accounting"), allow("read_financial:accounting")],
    },
    denied: {
      type: "managed",
      statements: [
        allow("read:accounting"),
        allow("read_financial:accounting"),
        deny("read:accounting"),
        allow("read:sales-invoice"),
      ],
    },
    scoped: {
      type: "managed",
      statements: [
        allow("read:accounting", "11111111-1111-1111-1111-111111111111"),
      ],
    },
  })

  it("a sales clerk sees no profit, cash, purchases or stock widgets", async () => {
    const ids = await layoutIds(service, "clerk")
    expect(ids).toContain("sales")
    expect(ids).toContain("receivables")
    for (const hidden of [
      "income",
      "expenses",
      "net_profit",
      "cash_on_hand",
      "purchases",
      "payables",
      "stock_snapshot",
      "stock_value",
      "cash_breakdown",
    ]) {
      expect(ids).not.toContain(hidden)
    }
  })

  it("403 on a guessed id, and the handler never runs", async () => {
    for (const id of [
      "income",
      "purchases",
      "stock_snapshot",
      "cash_on_hand",
    ]) {
      const r = await service.getWidget("clerk", ORG, id, query)
      expect(r).toMatchObject({
        success: false,
        error: "ROLE_PERMISSION_DENIED",
      })
    }
    expect(handler).not.toHaveBeenCalled()
  })

  it("composite: stock snapshot needs both item and stock-movement (AC15)", async () => {
    expect(await layoutIds(service, "warehouse")).toContain("stock_snapshot")
    expect(await layoutIds(service, "itemOnly")).not.toContain("stock_snapshot")
    expect(
      await service.getWidget("itemOnly", ORG, "stock_snapshot", query)
    ).toMatchObject({
      success: false,
      error: "ROLE_PERMISSION_DENIED",
    })
  })

  it("an explicit deny beats an allow from another role (AC3)", async () => {
    const ids = await layoutIds(service, "denied")
    for (const hidden of [
      "income",
      "expenses",
      "net_profit",
      "cash_on_hand",
      "cash_breakdown",
      "stock_value",
    ]) {
      expect(ids).not.toContain(hidden)
    }
    expect(ids).toContain("sales")
  })

  it("a record scoped grant never satisfies a collection check (AC5, evaluator)", async () => {
    expect(await layoutIds(service, "scoped")).toEqual([])
    expect(
      await service.getWidget("scoped", ORG, "income", query)
    ).toMatchObject({
      success: false,
      error: "ROLE_PERMISSION_DENIED",
    })
  })

  it("an unknown widget id is 404 for a member", async () => {
    expect(await service.getWidget("clerk", ORG, "nope", query)).toMatchObject({
      success: false,
      error: "DASHBOARD_WIDGET_NOT_FOUND",
    })
  })
})

describe("dashboard service: entitlements (AC7)", () => {
  it.each(["off", "locked", "blocked_by_dependency", "winding_down"])(
    "module state %s omits the widgets and answers 403 with the dashboard code",
    async (state) => {
      const { service, handler } = build(
        { owner: { type: "owner" } },
        { ...stateEnabled, accounting: state }
      )
      const ids = await layoutIds(service, "owner")
      for (const hidden of [
        "income",
        "expenses",
        "net_profit",
        "cash_on_hand",
        "cash_breakdown",
        "stock_value",
      ]) {
        expect(ids).not.toContain(hidden)
      }
      expect(ids).toContain("sales")
      const r = await service.getWidget("owner", ORG, "income", query)
      expect(r).toMatchObject({
        success: false,
        error: "DASHBOARD_MODULE_NOT_ENABLED",
      })
      expect(handler).not.toHaveBeenCalled()
    }
  )
  it("a source module off omits only that HR widget, never an error card (#476 D-REP-13)", async () => {
    const { service, handler } = build(
      { owner: { type: "owner" } },
      { ...stateEnabled, hr_leave: "off" }
    )
    const ids = await layoutIds(service, "owner")
    expect(ids).not.toContain("hr_leave_liability")
    // Absence reads approved leave too, so hr_leave off omits it as
    // well — never an error card, never a fabricated zero
    // (CI fix round 3).
    expect(ids).not.toContain("hr_absence")
    expect(ids).toContain("hr_headcount")
    // A guessed id answers the dashboard module code, handler unrun.
    const r = await service.getWidget("owner", ORG, "hr_absence", query)
    expect(r).toMatchObject({
      success: false,
      error: "DASHBOARD_MODULE_NOT_ENABLED",
    })
    expect(handler).not.toHaveBeenCalled()
  })
  it("a missing module in the snapshot counts as not enabled", async () => {
    const { service } = build({ owner: { type: "owner" } }, {})
    expect(await layoutIds(service, "owner")).toEqual([])
  })
})

describe("dashboard service: responses (AC13) and the skeleton", () => {
  const ping: DashboardWidgetSpec = {
    id: "income",
    access: { mode: "all", keys: ["read:accounting"] },
    product: "accounting",
    size: "kpi",
  }
  it("adds id and scope organization to every widget response", async () => {
    const { service } = build({ owner: { type: "owner" } }, stateEnabled, [
      ping,
    ])
    const r = await service.getWidget("owner", ORG, "income", query)
    expect(r).toEqual({
      success: true,
      data: { id: "income", scope: "organization", data: { value: "1" } },
    })
  })
  it("a registry widget without a handler is not listed and answers 404", async () => {
    const service = createDashboardService({
      repository: {
        isOrgMember: async () => true,
        getModuleStates: async () => stateEnabled,
        getOrgSettings: async () => ({ currency: "EGP", timezone: "Africa/Cairo" }),
      },
      checker: { check: async () => true },
      handlers: {},
    })
    const layout = await service.getLayout("u", ORG)
    expect(layout).toMatchObject({ success: true, data: { widgets: [] } })
    expect(await service.getWidget("u", ORG, "income", query)).toMatchObject({
      success: false,
      error: "DASHBOARD_WIDGET_NOT_FOUND",
    })
  })
  it("checks permissions at collection level, never with a resource id", async () => {
    const check = vi.fn(async () => true)
    const service = createDashboardService({
      repository: {
        isOrgMember: async () => true,
        getModuleStates: async () => stateEnabled,
        getOrgSettings: async () => ({ currency: "EGP", timezone: "Africa/Cairo" }),
      },
      checker: { check },
      handlers: { income: async () => ({ success: true, data: {} }) },
      registry: [ping],
    })
    await service.getWidget("u", ORG, "income", query)
    for (const call of check.mock.calls as unknown as unknown[][])
      expect(call[2]).toEqual({ orgId: ORG })
  })
  it("rejects an invalid range with 422", async () => {
    const { service } = build({ owner: { type: "owner" } })
    const r = await service.getWidget("owner", ORG, "income", {
      range: "custom",
      compare: true,
    })
    expect(r).toMatchObject({
      success: false,
      error: "DASHBOARD_INVALID_RANGE",
    })
  })
})

describe("evaluator facts the dashboard relies on (AC5)", () => {
  const catalogKey = "read:accounting" as PermissionKey
  /** The production decision, reached the way the checker reaches it. */
  const decides = (statements: Statement[], key: PermissionKey) => {
    const { action, resource } = parsePermissionKey(key)
    return canAccess(
      { kind: "member", orgUserId: "u-1", statements, onlySystemRoles: false },
      { action, resource }
    )
  }
  it("a wildcard read grant never covers the financial action (#1182)", () => {
    const financial = "read_financial:accounting" as PermissionKey
    const viewerRead = {
      effect: "allow",
      resource: "*",
      action: "read",
      resourceId: "*",
    } as Statement
    expect(decides([viewerRead], financial)).toBe(false)
    expect(
      decides([viewerRead, allow("read_financial:accounting")], financial)
    ).toBe(true)
  })
  it("deny beats allow", () => {
    expect(
      decides(
        [allow(catalogKey), deny(catalogKey)],
        catalogKey
      )
    ).toBe(false)
  })
  it("a record scoped allow does not satisfy a collection check", () => {
    expect(
      decides([allow(catalogKey, "rec-1")], catalogKey)
    ).toBe(false)
  })
  it("a record scoped deny does not remove the collection allow (known gap, SPEC 5.6)", () => {
    expect(
      decides(
        [allow(catalogKey), { ...deny(catalogKey), resourceId: "rec-1" }],
        catalogKey
      )
    ).toBe(true)
  })
  it("no statement means no access", () => {
    expect(decides([], catalogKey)).toBe(false)
  })
})

describe("validateRange", () => {
  const q = (o: Partial<Parameters<typeof validateRange>[0]>) => ({
    range: "this_month" as const,
    compare: true,
    ...o,
  })
  it("accepts presets without dates", () =>
    expect(validateRange(q({}))).toEqual({ preset: "this_month" }))
  it("rejects a preset that carries dates", () =>
    expect(validateRange(q({ from: "2026-01-01" }))).toBeNull())
  it("custom needs both dates", () =>
    expect(
      validateRange(q({ range: "custom", from: "2026-01-01" }))
    ).toBeNull())
  it("custom is inclusive and from <= to", () => {
    expect(
      validateRange(
        q({ range: "custom", from: "2026-03-05", to: "2026-03-05" })
      )
    ).not.toBeNull()
    expect(
      validateRange(
        q({ range: "custom", from: "2026-03-06", to: "2026-03-05" })
      )
    ).toBeNull()
  })
  it("rejects impossible dates", () =>
    expect(
      validateRange(
        q({ range: "custom", from: "2026-02-30", to: "2026-03-05" })
      )
    ).toBeNull())
  it("allows up to 24 months and no more", () => {
    expect(
      validateRange(
        q({ range: "custom", from: "2025-01-01", to: "2026-12-31" })
      )
    ).not.toBeNull()
    expect(
      validateRange(
        q({ range: "custom", from: "2025-01-01", to: "2027-01-01" })
      )
    ).toBeNull()
  })
})
