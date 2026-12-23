import { describe, expect, it } from "vitest"

import type { CartLine } from "./cart"
import {
  cartStorageKey,
  clearCart,
  readCart,
  readStoredLine,
  restoreWarehouseGate,
  restoreOutcome,
  restoreTargetWarehouse,
  restoredCartFitsContext,
  writeCart,
  type CartStorage,
} from "./cart-persistence"

const memoryStorage = (
  initial: Record<string, string> = {}
): CartStorage & {
  data: Record<string, string>
} => {
  const data = { ...initial }
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v
    },
    removeItem: (k) => {
      delete data[k]
    },
  }
}

const line = (over: Partial<CartLine> = {}): CartLine => ({
  key: "l1",
  itemId: "item-1",
  name: "Tea",
  unitId: "unit-1",
  unitLabel: "pc",
  qty: "2",
  price: "12.50",
  discount: "0",
  ...over,
})

const MEMBER = "member-1"
const ORG = "org-1"

describe("preserved POS cart (#624 criteria 3 and 4)", () => {
  it("round-trips a cart with its stock location", () => {
    const s = memoryStorage()
    expect(writeCart(s, MEMBER, ORG, [line()], "wh-1", "loc-1")).toBe(true)
    const back = readCart(s, MEMBER, ORG, 2)
    expect(back?.cart).toEqual([line()])
    expect(back?.warehouseId).toBe("wh-1")
    expect(back?.locationId).toBe("loc-1")
    expect(back?.dropped).toBe(0)
  })

  it("keys by member and organization, so a shared terminal never shows another cashier's cart", () => {
    const s = memoryStorage()
    writeCart(s, MEMBER, ORG, [line()], "wh-1", "loc-1")
    expect(readCart(s, "member-2", ORG, 2)).toBeNull()
    expect(readCart(s, MEMBER, "org-2", 2)).toBeNull()
    expect(cartStorageKey(MEMBER, ORG)).not.toBe(
      cartStorageKey(MEMBER, "org-2")
    )
  })

  it("writes and reads nothing without a member id", () => {
    const s = memoryStorage()
    expect(writeCart(s, undefined, ORG, [line()], "wh-1", "loc-1")).toBe(false)
    expect(readCart(s, undefined, ORG, 2)).toBeNull()
    expect(Object.keys(s.data)).toEqual([])
  })

  it("clears instead of storing an empty cart", () => {
    const s = memoryStorage()
    writeCart(s, MEMBER, ORG, [line()], "wh-1", "loc-1")
    expect(writeCart(s, MEMBER, ORG, [], "wh-1", "loc-1")).toBe(false)
    expect(readCart(s, MEMBER, ORG, 2)).toBeNull()
    expect(s.data[cartStorageKey(MEMBER, ORG)]).toBeUndefined()
  })

  it("clearCart removes the entry", () => {
    const s = memoryStorage()
    writeCart(s, MEMBER, ORG, [line()], "wh-1", "loc-1")
    clearCart(s, MEMBER, ORG)
    expect(readCart(s, MEMBER, ORG, 2)).toBeNull()
  })

  it("drops a line it cannot trust instead of repairing it", () => {
    const s = memoryStorage()
    writeCart(s, MEMBER, ORG, [line(), line({ key: "l2" })], "wh-1", "loc-1")
    const key = cartStorageKey(MEMBER, ORG)
    const payload = JSON.parse(s.data[key]!)
    payload.cart[1] = { ...payload.cart[1], qty: "-1" }
    s.data[key] = JSON.stringify(payload)

    const back = readCart(s, MEMBER, ORG, 2)
    expect(back?.cart.map((l) => l.key)).toEqual(["l1"])
    expect(back?.dropped).toBe(1)
  })

  it("keeps the live empty-price line, which is a state and not corruption", () => {
    expect(readStoredLine({ ...line(), price: "" }, 2)).not.toBeNull()
  })

  it("refuses a price with more decimals than the currency", () => {
    expect(readStoredLine({ ...line(), price: "12.505" }, 2)).toBeNull()
    expect(readStoredLine({ ...line(), price: "12.505" }, 3)).not.toBeNull()
  })

  it("discards a payload from another version rather than guessing at it", () => {
    const s = memoryStorage()
    s.data[cartStorageKey(MEMBER, ORG)] = JSON.stringify({
      version: 99,
      cart: [line()],
    })
    expect(readCart(s, MEMBER, ORG, 2)).toBeNull()
  })

  it("survives a corrupt or hostile payload without throwing", () => {
    const s = memoryStorage()
    s.data[cartStorageKey(MEMBER, ORG)] = "not json"
    expect(readCart(s, MEMBER, ORG, 2)).toBeNull()
    s.data[cartStorageKey(MEMBER, ORG)] = JSON.stringify({
      version: 1,
      cart: "nope",
    })
    expect(readCart(s, MEMBER, ORG, 2)).toBeNull()
    s.data[cartStorageKey(MEMBER, ORG)] = JSON.stringify({
      version: 1,
      cart: [null, 42, "x"],
    })
    expect(readCart(s, MEMBER, ORG, 2)).toEqual({
      cart: [],
      warehouseId: "",
      locationId: "",
      dropped: 3,
    })
  })

  it("swallows a storage that throws, in both directions", () => {
    const broken: CartStorage = {
      getItem: () => {
        throw new Error("quota")
      },
      setItem: () => {
        throw new Error("quota")
      },
      removeItem: () => {
        throw new Error("quota")
      },
    }
    expect(readCart(broken, MEMBER, ORG, 2)).toBeNull()
    expect(writeCart(broken, MEMBER, ORG, [line()], "wh-1", "loc-1")).toBe(
      false
    )
    expect(() => clearCart(broken, MEMBER, ORG)).not.toThrow()
  })

  it("restores only into a stock location that still exists", () => {
    expect(
      restoredCartFitsContext({ locationId: "loc-1" }, ["loc-1", "loc-2"])
    ).toBe(true)
    expect(restoredCartFitsContext({ locationId: "loc-1" }, ["loc-2"])).toBe(
      false
    )
    // No saved location is not a fit either: the cart could not be charged from anywhere.
    expect(restoredCartFitsContext({ locationId: "" }, ["loc-1"])).toBe(false)
  })
})

describe("restore decision (#624 criterion 4)", () => {
  const stored = (
    over: Partial<Parameters<typeof restoreOutcome>[0]> = {}
  ) => ({
    cart: [line()],
    warehouseId: "wh-1",
    locationId: "loc-1",
    dropped: 0,
    ...over,
  })

  it("restores a cart whose location still exists", () => {
    expect(restoreOutcome(stored(), ["loc-1"], "ready")).toEqual({
      action: "restore",
      cart: [line()],
      warehouseId: "wh-1",
      locationId: "loc-1",
      dropped: 0,
    })
  })

  it("drops a cart whose location is gone, rather than landing in another one", () => {
    expect(restoreOutcome(stored(), ["loc-2"], "ready")).toEqual({
      action: "drop",
      dropped: 0,
    })
  })

  it("drops a saved cart that had no usable line", () => {
    expect(
      restoreOutcome(stored({ cart: [], dropped: 2 }), ["loc-1"], "ready")
    ).toEqual({
      action: "drop",
      dropped: 2,
    })
  })

  it("does nothing when nothing was saved", () => {
    expect(restoreOutcome(null, ["loc-1"], "ready")).toEqual({ action: "none" })
  })

  // The three-state rule, which is the point of the readiness argument: a list that has not
  // arrived and a list that failed are not a list that is empty. Treating either as empty drops
  // a good cart, and an empty answer also stops the screen deciding at all, which is how a
  // parked cart is lost while the screen sits waiting.
  it("waits while the location list is still loading, touching nothing", () => {
    expect(restoreOutcome(stored(), [], "pending")).toEqual({ action: "wait" })
    expect(restoreOutcome(stored(), ["loc-1"], "pending")).toEqual({
      action: "wait",
    })
  })

  it("waits when the location list failed, instead of reading the failure as empty", () => {
    expect(restoreOutcome(stored(), [], "failed")).toEqual({ action: "wait" })
  })

  it("drops only when the list loaded and is genuinely empty", () => {
    expect(restoreOutcome(stored(), [], "ready")).toEqual({
      action: "drop",
      dropped: 0,
    })
  })
})

describe("which warehouse the restore is checked against (#624 criterion 4, #1912)", () => {
  // The bug this covers, caught by the first ready-tier e2e run: the cart was saved in one warehouse
  // and the screen, freshly loaded, lists the organization's first warehouse. The check compared the
  // saved bin against another warehouse's bins and dropped a good cart on every reload.
  it("names the warehouse the cart was parked in", () => {
    expect(restoreTargetWarehouse({ warehouseId: "wh-2" })).toBe("wh-2")
  })

  it("names none when the payload carried none, so the screen keeps its own selection", () => {
    expect(restoreTargetWarehouse({ warehouseId: "" })).toBeNull()
    expect(restoreTargetWarehouse(null)).toBeNull()
  })

  it("decides only once the screen points at the cart's own warehouse", () => {
    expect(
      restoreWarehouseGate(
        { warehouseId: "wh-2" },
        "wh-2",
        ["wh-1", "wh-2"],
        "ready"
      )
    ).toBe("decide")
    expect(
      restoreWarehouseGate(
        { warehouseId: "wh-2" },
        "wh-1",
        ["wh-1", "wh-2"],
        "ready"
      )
    ).toBe("wait")
  })

  it("decides straight away when the payload named no warehouse", () => {
    expect(
      restoreWarehouseGate({ warehouseId: "" }, "wh-1", ["wh-1"], "ready")
    ).toBe("decide")
    expect(restoreWarehouseGate(null, "", [], "ready")).toBe("decide")
  })

  // #1912: the cart's warehouse is gone. Waiting here is not patience - the screen can never point at a
  // warehouse the organization no longer has, so the cart would sit in storage forever behind an empty
  // register with nothing said. This is the case the register used to hang on.
  it("drops when the cart's warehouse is not among the organization's warehouses", () => {
    expect(
      restoreWarehouseGate(
        { warehouseId: "wh-gone" },
        "wh-1",
        ["wh-1", "wh-2"],
        "ready"
      )
    ).toBe("drop")
    expect(
      restoreWarehouseGate({ warehouseId: "wh-gone" }, "", [], "ready")
    ).toBe("drop")
  })

  it("waits rather than dropping while the warehouse list is still loading or has failed", () => {
    // An empty list that has not arrived looks exactly like an organization with no warehouses at all.
    expect(
      restoreWarehouseGate({ warehouseId: "wh-2" }, "wh-1", [], "pending")
    ).toBe("wait")
    expect(
      restoreWarehouseGate({ warehouseId: "wh-2" }, "wh-1", [], "failed")
    ).toBe("wait")
  })
})
