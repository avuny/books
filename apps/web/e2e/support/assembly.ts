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

export interface AssemblySeed {
  /** Draft with a cost line, shown on the list and draft detail shots. Never posted: an e2e
   * organization has no chart of accounts, and posting additional cost needs the
   * ASSEMBLY_COST_ABSORBED mapping. */
  draftId: string
  draftNumber: string
  /** Draft without cost lines: the one the spec posts and then reverses through the UI. */
  postableId: string
  postableNumber: string
  componentName: string
  outputName: string
}

export interface ExpenseAccountSeed {
  id: string
  /** Code then name: the label the picker option, the list cell and the details row show. */
  label: string
}

/**
 * Arrange helper: one active, postable expense account in the organization's chart of accounts.
 * A fresh e2e organization starts with an empty chart, so without this the picker has nothing to
 * offer. The e2e server runs with the module gate off (playwright.config.ts), which is what lets
 * the accounting route answer on a free-plan organization.
 */
export async function createExpenseAccount(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<ExpenseAccountSeed> {
  const tag = uniqueId()
  const code = `69${tag.slice(-6)}`.toUpperCase()
  const name = `Absorption ${tag}`
  const created = await call<IdOnly & { code: string; name: string }>(
    request,
    account,
    "POST",
    `/accounting/organizations/${orgId}/accounts`,
    { code, name, type: "EXPENSE" }
  )
  return { id: created.id, label: `${created.code} ${created.name}` }
}

export interface CostTypeRead {
  id: string
  name: string
  expenseAccountId: string | null
  expenseAccountCode: string | null
}

/**
 * Reads a cost type back through the API. The tests assert against this rather than the pixels:
 * a select can show a value that was never persisted.
 */
export async function findAssemblyCostType(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  name: string
): Promise<CostTypeRead | undefined> {
  const page = await call<Page<CostTypeRead>>(
    request,
    account,
    "GET",
    `/assemblyCostType/organizations/${orgId}/assembly-cost-types`
  )
  const items = Array.isArray(page) ? page : (page.items ?? [])
  return items.find((costType) => costType.name === name)
}

/** Posts a draft order through the API, the same call the detail page's post button makes. */
export async function postAssemblyOrder(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  orderId: string
): Promise<void> {
  await call(
    request,
    account,
    "POST",
    `/assemblyOrder/organizations/${orgId}/assembly-orders/${orderId}/post`
  )
}

/**
 * Arrange helper: unit, category, warehouse with a stockable bin, two components with stock,
 * an assemble-able kit, and two draft assembly orders (one with a cost line, one without).
 */
export async function seedAssemblyOrders(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<AssemblySeed> {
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
    { name: `Assembly ${tag}` }
  )
  const warehouse = await call<IdOnly>(
    request,
    account,
    "POST",
    `/warehouse${org}/warehouses`,
    {
      code: `W${tag}`.slice(0, 12).toUpperCase(),
      name: `Warehouse ${tag}`,
      createDefaultLocation: true,
    }
  )
  const locations = await call<
    Page<IdOnly & { warehouseId?: string; isStockable?: boolean }>
  >(request, account, "GET", `/warehouseLocation${org}/locations`)
  const all = Array.isArray(locations) ? locations : (locations.items ?? [])
  const mine = all.filter((l) => l.warehouseId === warehouse.id)
  const bin = mine.find((l) => l.isStockable) ?? mine[0]
  if (!bin) throw new Error("the warehouse has no default location")

  const makeItem = (name: string, extra: Record<string, unknown> = {}) =>
    call<IdOnly>(request, account, "POST", `/item${org}/items`, {
      name,
      categoryId: category.id,
      baseUnitId: unit.id,
      ...extra,
    })
  const bracketName = `Bracket ${tag}`
  const hingeName = `Hinge ${tag}`
  const kitName = `Gate kit ${tag}`
  const bracket = await makeItem(bracketName, {
    openingStock: {
      lines: [{ locationId: bin.id, quantity: "50", cost: "110" }],
    },
  })
  const hinge = await makeItem(hingeName, {
    openingStock: {
      lines: [{ locationId: bin.id, quantity: "80", cost: "45" }],
    },
  })
  const kit = await makeItem(kitName, { canAssembled: true })

  // Listing the cost types lazily inserts the seeded defaults (Labor and friends).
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

  const base = `/assemblyOrder${org}/assembly-orders`
  const today = new Date().toISOString().slice(0, 10)
  const orderBody = {
    warehouseId: warehouse.id,
    assemblyDate: today,
    output: {
      itemId: kit.id,
      toLocationId: bin.id,
      unitId: unit.id,
      quantity: "2",
    },
    components: [
      {
        itemId: bracket.id,
        fromLocationId: bin.id,
        unitId: unit.id,
        quantity: "4",
      },
      {
        itemId: hinge.id,
        fromLocationId: bin.id,
        unitId: unit.id,
        quantity: "2",
      },
    ],
  }
  const draft = await call<IdOnly & { number: string }>(
    request,
    account,
    "POST",
    base,
    {
      ...orderBody,
      notes: `Draft note ${tag}`,
      costLines: [{ costTypeId: labor.id, amountMinor: "500" }],
    }
  )
  const postable = await call<IdOnly & { number: string }>(
    request,
    account,
    "POST",
    base,
    orderBody
  )

  return {
    draftId: draft.id,
    draftNumber: draft.number,
    postableId: postable.id,
    postableNumber: postable.number,
    componentName: bracketName,
    outputName: kitName,
  }
}
