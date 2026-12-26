import { describe, expect, it } from "vitest"

import {
  chargeGate,
  posSaleCanCreate,
  type ChargeGateInput,
} from "./pos-sale-permissions"

const allowed: ChargeGateInput = {
  canCreateSale: true,
  permissionsLoading: false,
  lineCount: 2,
  everyLinePriced: true,
  totalsValid: true,
  hasLocation: true,
  pending: false,
}

describe("pos sale permission", () => {
  it("lets an owner create a sale whatever the statements say", () => {
    expect(posSaleCanCreate({ isOwner: true, statements: [] })).toBe(true)
  })

  it("reads the create permission from the snapshot", () => {
    expect(
      posSaleCanCreate({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "pos_sale",
            action: "create",
            resourceId: "*",
          },
        ],
      })
    ).toBe(true)
  })

  it("does not invent a permission when the answer is missing", () => {
    expect(posSaleCanCreate(null)).toBe(false)
    expect(posSaleCanCreate({ isOwner: false, statements: [] })).toBe(false)
  })
})

describe("charge gate", () => {
  it("allows the charge when the sale is complete and the cashier may create one", () => {
    expect(chargeGate(allowed)).toEqual({ canCharge: true, blockedBy: null })
  })

  it("blocks on the missing permission before the cart is built, and names it as the reason", () => {
    expect(
      chargeGate({
        ...allowed,
        canCreateSale: false,
        lineCount: 0,
        everyLinePriced: false,
      })
    ).toEqual({
      canCharge: false,
      blockedBy: "permission",
    })
  })

  it("blocks a full cart on the permission too, rather than letting it reach the charge", () => {
    expect(chargeGate({ ...allowed, canCreateSale: false })).toEqual({
      canCharge: false,
      blockedBy: "permission",
    })
  })

  it("does not flash a locked button while permissions are still loading", () => {
    expect(
      chargeGate({ ...allowed, canCreateSale: false, permissionsLoading: true })
    ).toEqual({
      canCharge: true,
      blockedBy: null,
    })
  })

  it("keeps the other reasons in their order once the permission is there", () => {
    expect(chargeGate({ ...allowed, pending: true })).toEqual({
      canCharge: false,
      blockedBy: "pending",
    })
    expect(chargeGate({ ...allowed, lineCount: 0 })).toEqual({
      canCharge: false,
      blockedBy: "cart",
    })
    expect(chargeGate({ ...allowed, everyLinePriced: false })).toEqual({
      canCharge: false,
      blockedBy: "prices",
    })
    expect(chargeGate({ ...allowed, totalsValid: false })).toEqual({
      canCharge: false,
      blockedBy: "totals",
    })
    expect(chargeGate({ ...allowed, hasLocation: false })).toEqual({
      canCharge: false,
      blockedBy: "location",
    })
  })
})
