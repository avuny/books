import { describe, expect, it } from "vitest"
import {
  parsePermissionKey,
  type EffectivePermissions,
  type PermissionKey,
  type PermissionStatement,
} from "@avuny/contracts"

import {
  POS_SALE_REQUIRED_PERMISSIONS,
  missingPosSalePermissions,
} from "./pos-sale.preflight.js"

// #1858: a quick sale refused part-way could leave an unreferenced DRAFT order behind, because the
// cleanup needs a delete grant the cashier may not hold. The preflight names every selling-path grant
// the cashier is missing before the first document is created, so a permission-denied sale writes
// nothing at all.
const statement = (
  key: PermissionKey,
  effect: "allow" | "deny" = "allow"
): PermissionStatement => {
  const { action, resource } = parsePermissionKey(key)
  return { effect, action, resource, resourceId: "*" }
}

const member = (
  statements: PermissionStatement[]
): EffectivePermissions => ({
  kind: "member",
  orgUserId: "org-user-1",
  statements,
})

const allSellingGrants = () =>
  POS_SALE_REQUIRED_PERMISSIONS.map((key) => statement(key))

describe("the grants a quick sale is checked for before it starts", () => {
  it("lets an owner ring a sale, because ownership is implicit full access", () => {
    expect(missingPosSalePermissions({ kind: "owner" })).toEqual([])
  })

  it("lets a cashier holding every selling-path grant ring a sale", () => {
    expect(missingPosSalePermissions(member(allSellingGrants()))).toEqual([])
  })

  it("names the confirm grant the QA role in #1858 was missing, before any order exists", () => {
    const grants = allSellingGrants().filter(
      (s) => !(s.action === "confirm" && s.resource === "sales_order")
    )
    expect(missingPosSalePermissions(member(grants))).toEqual([
      "confirm:sales-order",
    ])
  })

  it("names every missing grant in step order, so an admin can fix the role in one pass", () => {
    const grants = [
      statement("create:sales-order"),
      statement("create:sales-delivery"),
      statement("create:sales-invoice"),
      statement("create:customer-payment"),
    ]
    expect(missingPosSalePermissions(member(grants))).toEqual([
      "confirm:sales-order",
      "read:sales-order",
      "post:sales-delivery",
      "post:sales-invoice",
      "read:sales-invoice",
      "post:customer-payment",
    ])
  })

  it("does not require the compensation grants, so a sale that would complete is not refused", () => {
    // No delete/cancel/reverse statements at all: whether a cashier must hold those is the owner's
    // A–D decision in #1858, and the preflight must not settle it by refusing the sale.
    expect(missingPosSalePermissions(member(allSellingGrants()))).toEqual([])
    expect(POS_SALE_REQUIRED_PERMISSIONS).not.toContain("delete:sales-order")
    expect(POS_SALE_REQUIRED_PERMISSIONS).not.toContain("cancel:sales-order")
    expect(POS_SALE_REQUIRED_PERMISSIONS).not.toContain(
      "reverse:sales-invoice"
    )
  })

  it("treats an explicit deny as missing even when an allow also matches", () => {
    const grants = [
      ...allSellingGrants(),
      statement("post:sales-invoice", "deny"),
    ]
    expect(missingPosSalePermissions(member(grants))).toEqual([
      "post:sales-invoice",
    ])
  })

  it("reports every grant missing for someone who is not a member of the organization", () => {
    expect(missingPosSalePermissions({ kind: "none" })).toEqual([
      ...POS_SALE_REQUIRED_PERMISSIONS,
    ])
  })
})
