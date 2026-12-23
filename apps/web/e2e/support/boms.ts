import type { APIRequestContext } from "@playwright/test"
import { API_URL } from "./env.ts"
import { uniqueId, type Account } from "./api.ts"

interface Envelope<T> {
  success: boolean
  data: T
}

async function call<T>(
  request: APIRequestContext,
  account: Account,
  method: "GET" | "POST",
  path: string,
  data?: unknown
): Promise<T> {
  const res = await request.fetch(`${API_URL}/api${path}`, {
    method,
    data,
    headers: { authorization: `Bearer ${account.accessToken}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `${method} ${path} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return body.data
}

type IdOnly = { id: string }
type Page<T> = { items?: T[] } | T[]

export interface BomSeed {
  bomId: string
  code: string
  name: string
  componentName: string
  outputName: string
}

/**
 * Arrange helper: unit, category, a component item and an output item, then one bill of materials
 * with two component lines and one additional-cost line. Listing the cost types first lazily
 * inserts the seeded defaults, which is where the cost line's type comes from.
 */
export async function seedBillOfMaterials(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<BomSeed> {
  const tag = uniqueId()
  const org = `/organizations/${orgId}`
  const unit = await call<IdOnly>(
    request,
    account,
    "POST",
    `/unit${org}/units`,
    {
      name: `Piece ${tag}`,
      symbol: `pc${tag}`.slice(0, 8),
      type: "count",
    }
  )
  const category = await call<IdOnly>(
    request,
    account,
    "POST",
    `/itemCategory${org}/item-categories`,
    {
      name: `BOM ${tag}`,
    }
  )
  const makeItem = (name: string, extra: Record<string, unknown> = {}) =>
    call<IdOnly>(request, account, "POST", `/item${org}/items`, {
      name,
      categoryId: category.id,
      baseUnitId: unit.id,
      ...extra,
    })
  const componentName = `Panel ${tag}`
  const screwName = `Screw ${tag}`
  const outputName = `Cabinet ${tag}`
  const panel = await makeItem(componentName)
  const screw = await makeItem(screwName)
  // The BOM service rejects an output item that is not marked as assembled (R2).
  const cabinet = await makeItem(outputName, { canAssembled: true })

  const costTypes = await call<Page<IdOnly & { isActive?: boolean }>>(
    request,
    account,
    "GET",
    `/assemblyCostType${org}/assembly-cost-types`
  )
  const costTypeList = Array.isArray(costTypes)
    ? costTypes
    : (costTypes.items ?? [])
  const labor = costTypeList.find((c) => c.isActive) ?? costTypeList[0]
  if (!labor) throw new Error("no assembly cost type available")

  const code = `BOM-${tag}`.toUpperCase().slice(0, 16)
  const name = `Cabinet BOM ${tag}`
  const bom = await call<IdOnly & { code: string; name: string }>(
    request,
    account,
    "POST",
    `/billOfMaterials${org}/boms`,
    {
      code,
      name,
      outputItemId: cabinet.id,
      outputUnitId: unit.id,
      outputQty: "1",
      // Two distinct components: the service rejects the same item twice (BOM_COMPONENT_DUPLICATE).
      lines: [
        { itemId: panel.id, unitId: unit.id, quantity: "2", scrapPercent: "0" },
        { itemId: screw.id, unitId: unit.id, quantity: "4", scrapPercent: "5" },
      ],
      costLines: [
        { costTypeId: labor.id, amountMinor: "500", scalesWithQty: true },
      ],
    }
  )

  return {
    bomId: bom.id,
    code: bom.code ?? code,
    name: bom.name ?? name,
    componentName,
    outputName,
  }
}
