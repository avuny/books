import { describe, expect, it } from "vitest"
import { createPermissionResolver, createRbacPermissionChecker } from "../role/role.permissions.js"
import { createDataExchangeService } from "./data-exchange.service.js"
import {
  ALIAS_ENTITIES,
  DATA_EXCHANGE_MODULES,
  exportKey,
  importKey,
} from "./data-exchange.permissions.js"
import type { DataExchangeRepository } from "./data-exchange.types.js"
import type { PermissionKey } from "@avuny/contracts"

const ORG = "11111111-1111-4111-8111-111111111111"
const ME = "22222222-2222-4222-8222-222222222222"

const ALL_KEYS = [
  ...DATA_EXCHANGE_MODULES.flatMap((m) => [importKey(m), exportKey(m)]),
  ...Object.keys(ALIAS_ENTITIES).map((k) => importKey(k)),
]

type MemberType = "owner" | "managed" | "portal" | "none"

/** Registry modules the service fixture actually exposes; the DTO only lists entities it is given. */
const FIXTURE_MODULES = ["item", "vendor", "warehouse"] as const

const STATEMENTS = [
  { effect: "allow", resource: "item", action: "import", resourceId: "*" },
  { effect: "allow", resource: "vendor", action: "export", resourceId: "*" },
  { effect: "deny", resource: "warehouse", action: "import", resourceId: "*" },
] as const

function repository(type: MemberType, counter: { queries: number }) {
  return {
    async findMembership() {
      counter.queries++
      if (type === "none") return null
      return { id: "member-1", type, isActive: true }
    },
    // Statements and role scope in one read (#735), so the query count these cases pin is unchanged.
    async listMemberPermissionBundle() {
      counter.queries++
      return { statements: [...STATEMENTS], onlySystemRoles: false }
    },
  } as never
}

function build(type: MemberType) {
  const counter = { queries: 0 }
  const resolver = createPermissionResolver({ repository: repository(type, counter) } as never)
  const checker = createRbacPermissionChecker({ resolver })
  const service = createDataExchangeService({
    repository: {} as unknown as DataExchangeRepository,
    permissions: checker,
    entities: [
      { key: "item", label: { en: "Items", ar: "الأصناف" } },
      { key: "vendor", label: { en: "Vendors", ar: "الموردون" } },
      { key: "warehouse", label: { en: "Warehouses", ar: "المخازن" } },
      ...Object.keys(ALIAS_ENTITIES).map((key) => ({ key, label: { en: key, ar: key } })),
    ],
  } as never)
  return { service, checker, counter }
}

/** What the per-key path answers, computed one check at a time. */
async function perKeyDecisions(checker: ReturnType<typeof createRbacPermissionChecker>) {
  const out: Record<string, boolean> = {}
  for (const key of ALL_KEYS) out[key] = await checker.check({ userId: ME }, key, { orgId: ORG, resourceId: ORG })
  return out
}

describe("data-exchange entities: one resolution instead of thirty-three checks (#1594)", () => {
  for (const type of ["owner", "managed", "portal", "none"] as const) {
    it(`returns the same decisions as the per-key path for a ${type} member`, async () => {
      const { service, checker } = build(type)
      const perKey = await perKeyDecisions(checker)

      const result = await service.listEntities(ME, ORG)
      const held = result.success ? new Map(result.data.items.map((i) => [i.key, i])) : new Map()

      // Parity over every registry key: the entity is listed exactly when the per-key path says the
      // caller holds its import or export key, and each of the two answers matches.
      for (const key of FIXTURE_MODULES) {
        const entity = held.get(key)
        const wantImport = perKey[importKey(key)]!
        const wantExport = perKey[exportKey(key)]!
        if (wantImport || wantExport) {
          expect(entity, `${key} should be listed`).toBeDefined()
          expect(entity!.canImport).toBe(wantImport)
          expect(entity!.canExport).toBe(wantExport)
        } else {
          expect(entity, `${key} should not be listed`).toBeUndefined()
        }
      }
      for (const key of Object.keys(ALIAS_ENTITIES)) {
        const wantImport = perKey[importKey(key)]!
        expect(held.has(key)).toBe(wantImport)
      }
    })
  }

  it("reads the membership once and the statements at most once per call", async () => {
    const owner = build("owner")
    await owner.service.listEntities(ME, ORG)
    expect(owner.counter.queries).toBe(1)

    const managed = build("managed")
    await managed.service.listEntities(ME, ORG)
    expect(managed.counter.queries).toBe(2)

    const none = build("none")
    await none.service.listEntities(ME, ORG)
    expect(none.counter.queries).toBe(1)
  })

  it("keeps the per-key path for a checker without resolveEffective", async () => {
    const calls: string[] = []
    const service = createDataExchangeService({
      repository: {} as unknown as DataExchangeRepository,
      permissions: {
        check: async (_a: { userId: string }, key: PermissionKey) => {
          calls.push(key as string)
          return key === importKey("item")
        },
      },
      entities: [{ key: "item", label: { en: "Items", ar: "الأصناف" } }],
    } as never)
    const r = await service.listEntities(ME, ORG)
    expect(r).toMatchObject({ success: true, data: { items: [{ key: "item", canImport: true, canExport: false }] } })
    expect(calls.length).toBe(ALL_KEYS.length)
  })
})
