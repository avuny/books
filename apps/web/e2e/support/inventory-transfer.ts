import type { APIRequestContext } from "@playwright/test"
import { setModule, uniqueId, type Account } from "./api.ts"
import { call } from "./sales.ts"

interface IdOnly {
  id: string
}

export interface ReceivedTransfer {
  transferId: string
  transferNumber: string
  itemName: string
  /** The two warehouses the transfer moves between, deliberately named apart (#1339). */
  sourceWarehouseName: string
  destinationWarehouseName: string
  /** The two bins the line moves between, with codes that cannot shadow each other. */
  sourceLocationCode: string
  destinationLocationCode: string
  /** The line's unit and the item's base unit: different symbols, joined from two rows. */
  unitSymbol: string
  baseUnitSymbol: string
  /** The quantity as entered on the line, in the line's unit. */
  requestedQuantity: string
}

interface UnitRow extends IdOnly {
  symbol?: string
}

interface TransferDetail {
  id: string
  number: string
  status: string
  sourceWarehouseName: string | null
  destinationWarehouseName: string | null
  lines: {
    sourceLocationCode: string | null
    destinationLocationCode: string | null
    unitSymbol: string | null
    baseUnitSymbol: string | null
    allocations: { id: string; pendingBaseQty: string }[]
  }[]
}

/**
 * Arrange helper: one RECEIVED inventory transfer whose source and destination labels all
 * differ, built through the real API (#1339).
 *
 * The transfer screens read warehouse names, location codes and unit symbols through joins
 * that take the same output column from two tables. The database half of that proof (explicit
 * SQL output names, asserted on the generated SQL) lives in
 * `inventory-transfer.repository.int.test.ts`; this arrangement exists so a browser spec can
 * show the rendered screens carrying both sides distinctly. Every joined value is therefore
 * made different on purpose: two warehouses with different names, two bins with different
 * codes, and a line entered in grams against a kilogram base unit, so `unitSymbol` and
 * `baseUnitSymbol` come from two different unit rows.
 *
 * The transfer is dispatched and received in full, because the RECEIVED detail is the state
 * the original screen failure was reported in (#1444): a draft would not exercise the
 * allocations the detail screen renders.
 */
export async function seedReceivedTransfer(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<ReceivedTransfer> {
  const tag = uniqueId()
  const org = `/organizations/${orgId}`

  // The transfers screen belongs to the advanced inventory module; without it the route
  // guard shows the locked panel instead of the list.
  await setModule(request, account, orgId, "inventory", true)
  await setModule(request, account, orgId, "inventory_advanced", true)

  // The system units carry a global kg<->g conversion, which is what lets a line name grams
  // against a kilogram base unit.
  const units = await call<{ items?: UnitRow[] } | UnitRow[]>(
    request,
    account,
    "GET",
    `/unit${org}/units?pageSize=100`
  )
  const unitRows = Array.isArray(units) ? units : (units.items ?? [])
  const kilogram = unitRows.find((u) => u.symbol === "kg")
  const gram = unitRows.find((u) => u.symbol === "g")
  if (!kilogram || !gram) {
    throw new Error(
      `the unit list has no kg/g pair to transfer between: ${JSON.stringify(unitRows.map((u) => u.symbol))}`
    )
  }

  const category = await call<IdOnly>(
    request,
    account,
    "POST",
    `/itemCategory${org}/item-categories`,
    { name: `Transfer Category ${tag}` }
  )

  const sourceWarehouseName = `Source Warehouse Alpha ${tag}`
  const destinationWarehouseName = `Destination Warehouse Beta ${tag}`
  const sourceWarehouse = await call<IdOnly>(
    request,
    account,
    "POST",
    `/warehouse${org}/warehouses`,
    {
      code: `WSRC${tag}`.slice(0, 12).toUpperCase(),
      name: sourceWarehouseName,
      createDefaultLocation: false,
    }
  )
  const destinationWarehouse = await call<IdOnly>(
    request,
    account,
    "POST",
    `/warehouse${org}/warehouses`,
    {
      code: `WDST${tag}`.slice(0, 12).toUpperCase(),
      name: destinationWarehouseName,
      createDefaultLocation: false,
    }
  )

  const sourceLocationCode = `SRC-BIN-${tag}`.slice(0, 20).toUpperCase()
  const destinationLocationCode = `DST-BIN-${tag}`.slice(0, 20).toUpperCase()
  const bin = (code: string, name: string) => ({
    code,
    name,
    type: "bin",
    isStockable: true,
    isPickable: true,
    isReceivable: true,
  })
  const sourceBin = await call<IdOnly>(
    request,
    account,
    "POST",
    `/warehouseLocation${org}/warehouses/${sourceWarehouse.id}/locations`,
    bin(sourceLocationCode, `Source Bin ${tag}`)
  )
  const destinationBin = await call<IdOnly>(
    request,
    account,
    "POST",
    `/warehouseLocation${org}/warehouses/${destinationWarehouse.id}/locations`,
    bin(destinationLocationCode, `Destination Bin ${tag}`)
  )

  const itemName = `Transfer Widget ${tag}`
  const item = await call<IdOnly>(
    request,
    account,
    "POST",
    `/item${org}/items`,
    {
      name: itemName,
      categoryId: category.id,
      baseUnitId: kilogram.id,
      sellingPrice: "100",
      costPrice: "40",
      openingStock: {
        lines: [{ locationId: sourceBin.id, quantity: "50", cost: "40" }],
      },
    }
  )

  // 5000 g of the 50 kg on hand: the line is entered in grams so the two unit symbols the
  // detail joins are different rows, not the same symbol read twice.
  const requestedQuantity = "5000"
  const created = await call<IdOnly & { number: string }>(
    request,
    account,
    "POST",
    `/inventoryTransfer${org}/inventory-transfers`,
    {
      date: new Date().toISOString().slice(0, 10),
      sourceWarehouseId: sourceWarehouse.id,
      destinationWarehouseId: destinationWarehouse.id,
      lines: [
        {
          itemId: item.id,
          sourceLocationId: sourceBin.id,
          destinationLocationId: destinationBin.id,
          unitId: gram.id,
          quantity: requestedQuantity,
        },
      ],
    }
  )

  const transferPath = `/inventoryTransfer${org}/inventory-transfers/${created.id}`
  await call(request, account, "POST", `${transferPath}/dispatch`, {})
  const dispatched = await call<TransferDetail>(
    request,
    account,
    "GET",
    transferPath
  )
  const allocation = dispatched.lines[0]?.allocations[0]
  if (!allocation) {
    throw new Error("the dispatched transfer has no allocation to receive")
  }
  await call(request, account, "POST", `${transferPath}/receive`, {
    lines: [
      { allocationId: allocation.id, baseQuantity: allocation.pendingBaseQty },
    ],
  })

  // Read the received record back through the API: the arrangement is only done when the
  // joined labels the screens will render are the distinct values seeded above.
  const received = await call<TransferDetail>(
    request,
    account,
    "GET",
    transferPath
  )
  const line = received.lines[0]
  if (
    received.status !== "RECEIVED" ||
    received.sourceWarehouseName !== sourceWarehouseName ||
    received.destinationWarehouseName !== destinationWarehouseName ||
    line?.sourceLocationCode !== sourceLocationCode ||
    line?.destinationLocationCode !== destinationLocationCode ||
    line?.unitSymbol !== "g" ||
    line?.baseUnitSymbol !== "kg"
  ) {
    throw new Error(
      `the received transfer does not carry the seeded labels: ${JSON.stringify(received)}`
    )
  }

  return {
    transferId: created.id,
    transferNumber: created.number,
    itemName,
    sourceWarehouseName,
    destinationWarehouseName,
    sourceLocationCode,
    destinationLocationCode,
    unitSymbol: "g",
    baseUnitSymbol: "kg",
    requestedQuantity,
  }
}
