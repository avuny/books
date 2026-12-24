import { describe, expect, it } from "vitest"
import { MODULE_LIST } from "../modules/derive.js"
import { PERMISSION_CATALOG } from "./permission-catalog.js"
import { SYSTEM_ROLES } from "./system-roles.js"

const viewer = SYSTEM_ROLES.find((r) => r.name === "Viewer")!
const has = (resource: string, action: string) =>
  viewer.statements.some(
    (s) =>
      s.effect === "allow" && s.resource === resource && s.action === action
  )

describe("Viewer system role", () => {
  it("can list every resource that has a list action", () => {
    for (const e of PERMISSION_CATALOG) {
      if (e.actions.includes("list")) {
        expect(has(e.resource, "list"), `list:${e.resource}`).toBe(true)
      }
    }
  })

  it("is read-only: no write action and no sensitive read", () => {
    const allowed = viewer.statements.filter((s) => s.effect === "allow")
    for (const s of allowed) {
      expect(["read", "list", "access"]).toContain(s.action)
      // `access` is the virtual mode resource only; it never appears on a business resource
      if (s.action === "access") expect(s.resource).toBe("mode")
    }
  })

  it("gets one mode-access grant per mode the registry opens to Viewer", () => {
    const grants = viewer.statements.filter(
      (s) =>
        s.resource === "mode" && s.action === "access" && s.effect === "allow"
    )
    expect(grants.length).toBeGreaterThan(0)
    for (const g of grants) expect(g.resourceId).not.toBe("pos")
  })
})

/**
 * HR system roles (D-HR-22, issue #464): derived from the registry HR
 * resources (product `hr_*`), seeded but never auto-assigned. Each
 * role carries exactly one `hr_scope` action. No `hr_payroll`
 * resources exist yet (#469), so the payroll-approve exclusion and
 * the Payroll Officer derivation are vacuous today and pick payroll
 * up automatically when it lands.
 */
const HR_RESOURCES = MODULE_LIST.filter((m) =>
  m.spec.product.startsWith("hr_")
)
const hrKeys = (
  keep: (resource: string, action: string, product: string) => boolean
) =>
  new Set(
    HR_RESOURCES.flatMap((m) =>
      m.permissions
        .filter((action) => keep(m.key, action, m.spec.product))
        .map((action) => `${action}:${m.key}`)
    )
  )
const role = (name: string) => SYSTEM_ROLES.find((r) => r.name === name)!
const keysOf = (name: string) =>
  new Set(
    role(name).statements
      .filter((s) => s.effect === "allow")
      .map((s) => `${s.action}:${s.resource}`)
  )
const HR_ROLE_NAMES = [
  "HR Admin",
  "HR Officer",
  "Payroll Officer",
  "Manager",
  "Employee",
]

describe("HR system roles (D-HR-22)", () => {
  it("adds the five HR roles with unique names, colliding with none", () => {
    const names = SYSTEM_ROLES.map((r) => r.name)
    expect(new Set(names).size).toBe(names.length)
    for (const name of HR_ROLE_NAMES) expect(names).toContain(name)
    for (const existing of ["Administrator", "Team manager", "Viewer"]) {
      expect(HR_ROLE_NAMES).not.toContain(existing)
    }
    // No duplicate statements: the explicit allows sit on actions
    // each role's derivation does not emit.
    for (const name of HR_ROLE_NAMES) {
      expect(role(name).statements.length, name).toBe(keysOf(name).size)
    }
  })

  it("HR Admin has every HR action and no non-HR resource", () => {
    const keys = keysOf("HR Admin")
    expect(keys).toEqual(
      hrKeys(
        (resource, action) =>
          resource !== "hr_scope" || action === "scope_all"
      )
    )
    expect(keys.has("read_sensitive:employee")).toBe(true)
    expect(keys.has("scope_all:hr_scope")).toBe(true)
    expect(keys.has("scope_own:hr_scope")).toBe(false)
    expect(keys.has("scope_direct_reports:hr_scope")).toBe(false)
  })

  it("HR Officer has no sensitive read, keeps scope_all", () => {
    const keys = keysOf("HR Officer")
    expect(keys).toEqual(
      hrKeys(
        (resource, action, product) =>
          action !== "read_sensitive" &&
          !(product === "hr_payroll" && action === "approve") &&
          (resource !== "hr_scope" || action === "scope_all")
      )
    )
    for (const key of keys) expect(key.startsWith("read_sensitive:")).toBe(false)
    expect(keys.has("scope_all:hr_scope")).toBe(true)
    expect(keys.has("scope_own:hr_scope")).toBe(false)
    expect(keys.has("scope_direct_reports:hr_scope")).toBe(false)
    // The payroll-approve leg is vacuous until #469 registers an
    // `hr_payroll` resource with an `approve` action; the exact-set
    // assertion above is what will catch it then.
  })

  it("Payroll Officer is employee read/list plus scope_all today", () => {
    // Exactly this set until #469: the `hr_payroll` derivation is
    // empty, so a payroll resource landing must extend this leg.
    expect(keysOf("Payroll Officer")).toEqual(
      new Set(["read:employee", "list:employee", "scope_all:hr_scope"])
    )
  })

  it.each([
    ["Manager", "scope_direct_reports:hr_scope"],
    ["Employee", "scope_own:hr_scope"],
  ])(
    "%s is read/list plus self-service request_change and its scope",
    (name, scopeKey) => {
      const keys = keysOf(name)
      expect(keys).toEqual(
        new Set([
          ...hrKeys(
            (_resource, action) => action === "read" || action === "list"
          ),
          "request_change:hr_self",
          scopeKey,
        ])
      )
      expect(keys.has("read:hr_self")).toBe(true)
      expect(keys.has("decide:hr_self")).toBe(false)
      for (const key of keys) {
        expect(key.startsWith("read_sensitive:")).toBe(false)
        expect(key.startsWith("read_all:")).toBe(false)
      }
      const scopeKeys = [...keys].filter((k) => k.endsWith(":hr_scope"))
      expect(scopeKeys).toEqual([scopeKey])
    }
  )
})

/**
 * #1433 (avuny ruling, option A): "Team manager" mirrors the HR
 * "Manager" read/list set plus `hr_scope:scope_direct_reports`, so a
 * manager can see their own direct reports. The scope grant is the
 * bound: it is the role's only `hr_scope` action and there is no
 * `scope_all`, `read_all`, sensitive, approve or write HR grant, so
 * the HR scope resolver (pinned server-side in
 * hr-scope-resolver.spec.ts, which feeds this role's real statements
 * through it) can only resolve these reads to direct reports.
 * Approvals stay with #1183's owner proposal.
 */
describe("Team manager HR reads (#1433)", () => {
  it("is the org grants plus HR read/list and direct-reports scope only", () => {
    const keys = keysOf("Team manager")
    expect(keys).toEqual(
      new Set([
        "read:organization",
        "*:organization_user",
        "*:organization_invitation",
        "read:role",
        ...hrKeys(
          (_resource, action) => action === "read" || action === "list"
        ),
        "scope_direct_reports:hr_scope",
      ])
    )
    // No duplicates between the org grants and the HR derivation.
    expect(role("Team manager").statements.length).toBe(keys.size)
  })

  it("mirrors the HR Manager read/list set, with no wider grant", () => {
    const hrSubset = (name: string) =>
      new Set(
        [...keysOf(name)].filter(
          (key) =>
            hrKeys(
              (_resource, action) => action === "read" || action === "list"
            ).has(key) || key.endsWith(":hr_scope")
        )
      )
    expect(hrSubset("Team manager")).toEqual(hrSubset("Manager"))

    const keys = keysOf("Team manager")
    const scopeKeys = [...keys].filter((k) => k.endsWith(":hr_scope"))
    expect(scopeKeys).toEqual(["scope_direct_reports:hr_scope"])
    for (const key of keys) {
      expect(key.startsWith("read_sensitive:")).toBe(false)
      expect(key.startsWith("read_all:")).toBe(false)
      expect(key.startsWith("approve:")).toBe(false)
    }
    // No HR write grant rides along: every HR key is read, list or
    // the one scope action.
    for (const key of hrSubset("Team manager")) {
      expect(key).toMatch(/^(read|list|scope_direct_reports):/)
    }
  })
})
