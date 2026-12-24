import { describe, expect, it } from "vitest"
import {
  SYSTEM_ROLES,
  type EffectivePermissions,
  type PermissionStatement,
} from "@avuny/contracts"
import {
  asEmployeeScopeResolver,
  asOnboardingScopeResolver,
  asUserIdsScopeResolver,
  createHrScopeResolver,
} from "../hr-scope-resolver.js"
import type { HrScopeEmployeePort } from "../hr-scope.types.js"

const ORG = "org-1"
const ACTOR = "user-actor"
const EMPLOYEE = "employee-actor"

const statement = (
  effect: "allow" | "deny",
  action: string,
  resource = "hr_scope",
  resourceId = "*"
): PermissionStatement =>
  ({ effect, resource, action, resourceId }) as PermissionStatement

const allow = (action: string, resource?: string, resourceId?: string) =>
  statement("allow", action, resource, resourceId)
const deny = (action: string, resource?: string, resourceId?: string) =>
  statement("deny", action, resource, resourceId)

const member = (
  statements: PermissionStatement[]
): EffectivePermissions => ({
  kind: "member",
  orgUserId: "org-user-1",
  statements,
})

interface FakeEmployees extends HrScopeEmployeePort {
  findByUserIdCalls: number
}

const fakeEmployees = (
  linked: { id: string } | null = { id: EMPLOYEE },
  reportUserIds: string[] = []
): FakeEmployees => {
  const fake: FakeEmployees = {
    findByUserIdCalls: 0,
    async findByUserId() {
      fake.findByUserIdCalls += 1
      return linked
    },
    async findDirectReportUserIds() {
      return reportUserIds
    },
  }
  return fake
}

const resolverFor = (
  eff: EffectivePermissions,
  employees: HrScopeEmployeePort = fakeEmployees()
) =>
  createHrScopeResolver({
    permissions: {
      async resolve() {
        return eff
      },
    },
    employees,
  })

describe("createHrScopeResolver (D-SEC-6/7/8, #464)", () => {
  it("resolves the owner to all, linked row kept, no user ids", async () => {
    const resolver = resolverFor({ kind: "owner" })

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toEqual({
      scope: "all",
      employeeId: EMPLOYEE,
      userIds: [],
    })
  })

  it("resolves kind none to own, no linked row, no lookup", async () => {
    const employees = fakeEmployees()
    const resolver = resolverFor({ kind: "none" }, employees)

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toEqual({
      scope: "own",
      employeeId: null,
      userIds: [ACTOR],
    })
    expect(employees.findByUserIdCalls).toBe(0)
  })

  it("resolves the Administrator wildcard to all", async () => {
    const resolver = resolverFor(member([allow("*", "*")]))

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toEqual({
      scope: "all",
      employeeId: EMPLOYEE,
      userIds: [],
    })
  })

  it("honours wildcard action and wildcard resource scope grants", async () => {
    await expect(
      resolverFor(member([allow("*")])).resolve(ACTOR, ORG)
    ).resolves.toMatchObject({ scope: "all" })
    await expect(
      resolverFor(member([allow("scope_all", "*")])).resolve(ACTOR, ORG)
    ).resolves.toMatchObject({ scope: "all" })
  })

  it("lets the widest allowed scope win across statements", async () => {
    const resolver = resolverFor(
      member([
        allow("scope_own"),
        allow("scope_direct_reports"),
        allow("scope_all"),
      ])
    )

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toEqual({
      scope: "all",
      employeeId: EMPLOYEE,
      userIds: [],
    })
  })

  it("resolves direct-reports over own, with report user ids", async () => {
    const resolver = resolverFor(
      member([allow("scope_own"), allow("scope_direct_reports")]),
      fakeEmployees({ id: EMPLOYEE }, ["user-report-1", "user-report-2"])
    )

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toEqual({
      scope: "direct-reports",
      employeeId: EMPLOYEE,
      userIds: [ACTOR, "user-report-1", "user-report-2"],
    })
  })

  it("bounds the shipped Team manager role to direct reports (#1433)", async () => {
    // Feed the role's real statements through the resolver: its HR
    // read/list grants must never resolve organisation-wide. The
    // only scope grant is scope_direct_reports (pinned in
    // system-roles.test.ts), so resolution is direct-reports with
    // exactly self plus the report user ids.
    const teamManager = SYSTEM_ROLES.find((r) => r.name === "Team manager")!
    const resolver = resolverFor(
      member([...teamManager.statements]),
      fakeEmployees({ id: EMPLOYEE }, ["user-report-1", "user-report-2"])
    )

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toEqual({
      scope: "direct-reports",
      employeeId: EMPLOYEE,
      userIds: [ACTOR, "user-report-1", "user-report-2"],
    })
  })

  it("resolves scope_own alone to own with the linked row", async () => {
    const resolver = resolverFor(member([allow("scope_own")]))

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toEqual({
      scope: "own",
      employeeId: EMPLOYEE,
      userIds: [ACTOR],
    })
  })

  it("defaults to own with the linked row, no statements", async () => {
    const resolver = resolverFor(member([]))

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toEqual({
      scope: "own",
      employeeId: EMPLOYEE,
      userIds: [ACTOR],
    })
  })

  it("defaults to own when only unrelated grants are held", async () => {
    const resolver = resolverFor(
      member([allow("read", "employee"), allow("list", "employee")])
    )

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toMatchObject({
      scope: "own",
      employeeId: EMPLOYEE,
    })
  })

  it("lets a deny of scope_all fall through to direct-reports", async () => {
    const resolver = resolverFor(
      member([
        allow("scope_all"),
        deny("scope_all"),
        allow("scope_direct_reports"),
      ]),
      fakeEmployees({ id: EMPLOYEE }, ["user-report-1"])
    )

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toEqual({
      scope: "direct-reports",
      employeeId: EMPLOYEE,
      userIds: [ACTOR, "user-report-1"],
    })
  })

  it("does not let a deny of a narrower action block scope_all", async () => {
    const resolver = resolverFor(
      member([allow("scope_all"), deny("scope_direct_reports")])
    )

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toMatchObject({
      scope: "all",
      employeeId: EMPLOYEE,
      userIds: [],
    })
  })

  it("suppresses the linked row and user ids on explicit deny scope_own", async () => {
    const employees = fakeEmployees()
    const resolver = resolverFor(member([deny("scope_own")]), employees)

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toEqual({
      scope: "own",
      employeeId: null,
      userIds: [],
    })
    expect(employees.findByUserIdCalls).toBe(0)
  })

  it("suppresses the row when deny scope_own beats allow", async () => {
    const resolver = resolverFor(
      member([allow("scope_own"), deny("scope_own")])
    )

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toMatchObject({
      scope: "own",
      employeeId: null,
      userIds: [],
    })
  })

  it("keeps the linked row when a wider scope is allowed", async () => {
    const resolver = resolverFor(
      member([deny("scope_own"), allow("scope_direct_reports")]),
      fakeEmployees({ id: EMPLOYEE }, ["user-report-1"])
    )

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toEqual({
      scope: "direct-reports",
      employeeId: EMPLOYEE,
      userIds: [ACTOR, "user-report-1"],
    })
  })

  it("resolves an unlinked own actor to own with no employee id", async () => {
    const resolver = resolverFor(
      member([allow("scope_own")]),
      fakeEmployees(null)
    )

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toEqual({
      scope: "own",
      employeeId: null,
      userIds: [ACTOR],
    })
  })

  it("resolves unlinked direct-reports to just themselves", async () => {
    const resolver = resolverFor(
      member([allow("scope_direct_reports")]),
      fakeEmployees(null, ["user-report-1"])
    )

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toEqual({
      scope: "direct-reports",
      employeeId: null,
      userIds: [ACTOR],
    })
  })

  it("resolves an unlinked all actor to all with no employee id", async () => {
    const resolver = resolverFor(
      member([allow("scope_all")]),
      fakeEmployees(null)
    )

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toEqual({
      scope: "all",
      employeeId: null,
      userIds: [],
    })
  })

  it("deduplicates report user ids, drops empty entries", async () => {
    const resolver = resolverFor(
      member([allow("scope_direct_reports")]),
      fakeEmployees({ id: EMPLOYEE }, [
        "user-report-1",
        ACTOR,
        "user-report-1",
        // The repository excludes null user ids; the resolver also
        // drops anything empty that reaches it.
        null as unknown as string,
        "user-report-2",
      ])
    )

    await expect(resolver.resolve(ACTOR, ORG)).resolves.toMatchObject({
      userIds: [ACTOR, "user-report-1", "user-report-2"],
    })
  })

  it("applies a statement scoped to this organization only", async () => {
    await expect(
      resolverFor(member([allow("scope_all", "hr_scope", ORG)])).resolve(
        ACTOR,
        ORG
      )
    ).resolves.toMatchObject({ scope: "all" })
    await expect(
      resolverFor(
        member([allow("scope_all", "hr_scope", "org-other")])
      ).resolve(
        ACTOR,
        ORG
      )
    ).resolves.toMatchObject({ scope: "own" })
  })
})

describe("scope resolver adapters (D-SEC-7, #464)", () => {
  const resolver = resolverFor(
    member([allow("scope_direct_reports")]),
    fakeEmployees({ id: EMPLOYEE }, ["user-report-1"])
  )

  it("adapts to the employee shape", async () => {
    await expect(
      asEmployeeScopeResolver(resolver).resolve(ACTOR, ORG)
    ).resolves.toEqual({ scope: "direct-reports", employeeId: EMPLOYEE })
  })

  it("adapts to the user-ids shape", async () => {
    await expect(
      asUserIdsScopeResolver(resolver).resolve(ACTOR, ORG)
    ).resolves.toEqual({
      scope: "direct-reports",
      userIds: [ACTOR, "user-report-1"],
    })
  })

  it("adapts to the onboarding shape", async () => {
    await expect(
      asOnboardingScopeResolver(resolver).resolve(ACTOR, ORG)
    ).resolves.toEqual({
      scope: "direct-reports",
      userIds: [ACTOR, "user-report-1"],
      employeeId: EMPLOYEE,
    })
  })
})
