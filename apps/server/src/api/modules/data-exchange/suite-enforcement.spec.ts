import { describe, expect, it } from "vitest"
import type { ProductModuleKey, TargetField } from "@avuny/contracts"
import { createDataExchangeService } from "./data-exchange.service.js"
import { entitySuite } from "./data-exchange.permissions.js"
import type { DataExchangeRepository } from "./data-exchange.types.js"
import type { ExportReader } from "./export-read.js"

const ORG = "11111111-1111-4111-8111-111111111111"
const ME = "22222222-2222-4222-8222-222222222222"

const targets: TargetField[] = [{ key: "name", label: { en: "Name", ar: "الاسم" }, required: true, importable: true, type: "text" }]
const ENTITIES = ["item", "customer", "sales_order", "vendor", "journal_entry", "item_opening_stock"].map((key) => ({ key, label: { en: key, ar: key } }))

// A sales-only organization: only the sales suite is effective. The user holds every key, so any
// refusal below comes from the suite check, not from permissions.
function setup(on: ProductModuleKey[]) {
  const inserted: unknown[] = []
  const exportRows: ExportReader = async (entity, _org, o) => (o.afterId ? [] : [{ id: "000001", name: `${entity} 1` }])
  const repository = {
    countOpenJobs: async () => 0,
    insertJob: async (j: Record<string, unknown>) => {
      inserted.push(j)
      return { id: "44444444-4444-4444-8444-444444444444", orgId: ORG, status: "UPLOADED", mode: "CREATE_ONLY", errorPolicy: "SKIP_INVALID", sourceSystem: "generic", createdBy: ME, createdAt: new Date(), updatedAt: new Date(), ...j }
    },
  } as unknown as DataExchangeRepository
  const service = createDataExchangeService({
    repository,
    permissions: { check: async () => true },
    moduleEnabled: async (_org, suite) => on.includes(suite),
    entities: ENTITIES,
    targets: () => targets,
    exportRows,
    now: () => new Date("2026-12-05T00:30:00Z"),
  })
  return { service, inserted }
}

const job = (entity: string) => ({ entity, sourceSystem: "generic" as const, fileName: "f.csv", fileSize: 10, parseSettings: undefined }) as never
const sync = (entity: string) =>
  ({ entity, format: "csv" as const, fields: [], includeInactive: false, csv: { delimiter: "comma" as const, bom: false, lineEnding: "lf" as const, quoteAll: false } }) as never

describe("entitySuite", () => {
  it("resolves aliases to the suite that owns the data", () => {
    expect(entitySuite("item")).toBe("inventory")
    expect(entitySuite("item_opening_stock")).toBe("inventory")
    expect(entitySuite("journal_entry")).toBe("accounting")
    expect(entitySuite("opening_balance")).toBe("accounting")
    expect(entitySuite("customer")).toBe("sales")
    expect(entitySuite("sales_order")).toBe("sales")
    expect(entitySuite("vendor")).toBe("purchasing")
    expect(entitySuite("not_an_entity")).toBeUndefined()
  })
})

describe("per-entity suite enforcement (issue #725)", () => {
  it("a sales-only organization cannot create an import job for items, but can for customers and sales orders", async () => {
    const { service, inserted } = setup(["sales"])
    expect(await service.createJob(ME, ORG, job("item"))).toMatchObject({ success: false, error: "MODULE_NOT_ENABLED" })
    expect(await service.createJob(ME, ORG, job("item_opening_stock"))).toMatchObject({ success: false, error: "MODULE_NOT_ENABLED" })
    expect(await service.createJob(ME, ORG, job("journal_entry"))).toMatchObject({ success: false, error: "MODULE_NOT_ENABLED" })
    expect(inserted).toHaveLength(0)
    expect(await service.createJob(ME, ORG, job("customer"))).toMatchObject({ success: true })
    expect(await service.createJob(ME, ORG, job("sales_order"))).toMatchObject({ success: true })
    expect(inserted).toHaveLength(2)
  })

  it("the same check covers the synchronous export", async () => {
    const { service } = setup(["sales"])
    expect(await service.exportSync(ME, ORG, sync("item"))).toMatchObject({ success: false, error: "MODULE_NOT_ENABLED" })
    expect(await service.exportSync(ME, ORG, sync("vendor"))).toMatchObject({ success: false, error: "MODULE_NOT_ENABLED" })
    expect(await service.exportSync(ME, ORG, sync("customer"))).toMatchObject({ success: true })
  })

  it("an organization with the suite on is not refused", async () => {
    const { service } = setup(["inventory", "accounting"])
    expect(await service.createJob(ME, ORG, job("item"))).toMatchObject({ success: true })
    expect(await service.createJob(ME, ORG, job("journal_entry"))).toMatchObject({ success: true })
  })

  it("a user without the permission still gets the permission error, not the suite one", async () => {
    const repository = {} as DataExchangeRepository
    const service = createDataExchangeService({
      repository,
      permissions: { check: async () => false },
      moduleEnabled: async () => false,
      entities: ENTITIES,
    })
    expect(await service.createJob(ME, ORG, job("item"))).toMatchObject({ success: false, error: "DATA_EXCHANGE_FORBIDDEN" })
  })

  it("without a port (unit setups) every suite counts as on", async () => {
    const service = createDataExchangeService({
      repository: { countOpenJobs: async () => 0, insertJob: async (j: object) => ({ id: "x", createdAt: new Date(), updatedAt: new Date(), ...j }) } as unknown as DataExchangeRepository,
      permissions: { check: async () => true },
      entities: ENTITIES,
    })
    expect(await service.createJob(ME, ORG, job("item"))).toMatchObject({ success: true })
  })
})
