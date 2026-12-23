import { describe, expect, it } from "vitest"
import type { InvoiceableDeliveryLineDto } from "@avuny/contracts"

import {
  buildOrderInvoiceLines,
  defaultQuantities,
  groupByDelivery,
  trimQty,
} from "./build-order-invoice"

const line = (
  over: Partial<InvoiceableDeliveryLineDto>
): InvoiceableDeliveryLineDto => ({
  salesDeliveryId: "d1",
  salesDeliveryNumber: "DEL-000001",
  salesDeliveryLineId: "l1",
  lineNo: 1,
  itemId: "i1",
  itemName: "Bolt",
  unitId: "u1",
  unitSymbol: "pc",
  deliveredQuantity: "10",
  uninvoicedQuantity: "6",
  ...over,
})

const two = [
  line({}),
  line({
    salesDeliveryId: "d2",
    salesDeliveryNumber: "DEL-000002",
    salesDeliveryLineId: "l2",
    uninvoicedQuantity: "5",
  }),
]

describe("buildOrderInvoiceLines", () => {
  it("starts every line at what is left to bill", () => {
    expect(defaultQuantities(two)).toEqual({ l1: "6", l2: "5" })
  })

  it("builds one invoice from lines of two deliveries", () => {
    const res = buildOrderInvoiceLines(two, { l1: "6", l2: "2.5" })
    expect(res).toEqual({
      ok: true,
      lines: [
        { salesDeliveryLineId: "l1", quantity: "6" },
        { salesDeliveryLineId: "l2", quantity: "2.5" },
      ],
    })
  })

  it("leaves out blank and zero lines", () => {
    const res = buildOrderInvoiceLines(two, { l1: "", l2: "0" })
    expect(res).toEqual({ ok: false, reason: "none" })
    const some = buildOrderInvoiceLines(two, { l1: "3", l2: "0.0" })
    expect(some).toEqual({
      ok: true,
      lines: [{ salesDeliveryLineId: "l1", quantity: "3" }],
    })
  })

  it("refuses more than is left and names the line", () => {
    expect(buildOrderInvoiceLines(two, { l1: "7" })).toEqual({
      ok: false,
      reason: "tooMuch",
      lineId: "l1",
    })
  })

  it("refuses text and negative numbers", () => {
    expect(buildOrderInvoiceLines(two, { l1: "abc" })).toEqual({
      ok: false,
      reason: "invalid",
      lineId: "l1",
    })
    expect(buildOrderInvoiceLines(two, { l2: "-1" })).toEqual({
      ok: false,
      reason: "invalid",
      lineId: "l2",
    })
  })
})

describe("trimQty", () => {
  it("drops the zeros the API pads quantities with", () => {
    expect(trimQty("2.000000")).toBe("2")
    expect(trimQty("2.500000")).toBe("2.5")
    expect(trimQty("10")).toBe("10")
    expect(trimQty("100.000000")).toBe("100")
  })

  it("starts a padded line at its trimmed quantity", () => {
    expect(
      defaultQuantities([line({ uninvoicedQuantity: "6.000000" })])
    ).toEqual({ l1: "6" })
  })
})

describe("groupByDelivery", () => {
  it("groups by delivery in API order", () => {
    const groups = groupByDelivery([
      ...two,
      line({ salesDeliveryLineId: "l3", lineNo: 2 }),
    ])
    expect(
      groups.map((g) => [g.number, g.lines.map((l) => l.salesDeliveryLineId)])
    ).toEqual([
      ["DEL-000001", ["l1", "l3"]],
      ["DEL-000002", ["l2"]],
    ])
  })
})
