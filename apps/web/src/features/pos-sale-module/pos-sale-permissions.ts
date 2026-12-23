import {
  hasPermission,
  type PermissionSnapshot,
  type PermissionStatement,
} from "@avuny/contracts"

/**
 * The permission creating a sale needs. The server refuses a charge without it, so the register asks the
 * same question before the cashier builds a cart rather than after (#2007).
 */
export const POS_SALE_CREATE_PERMISSION = "create:pos-sale"

function normalizeStatement(s: {
  effect?: string
  resource: string
  action: string
  resourceId?: string
}): PermissionStatement {
  return {
    effect: s.effect === "deny" ? "deny" : "allow",
    resource: s.resource as PermissionStatement["resource"],
    action: s.action as PermissionStatement["action"],
    resourceId: s.resourceId ?? "*",
  }
}

/** Whether a permission snapshot allows creating a sale. Owners always may; an empty snapshot never does. */
export function posSaleCanCreate(
  snapshot: { isOwner?: boolean; statements?: unknown[] } | null | undefined
): boolean {
  if (!snapshot) return false
  const normalized: PermissionSnapshot = {
    isOwner: Boolean(snapshot.isOwner),
    statements: (snapshot.statements ?? []).map((s) =>
      normalizeStatement(s as Parameters<typeof normalizeStatement>[0])
    ),
  }
  return hasPermission(normalized, POS_SALE_CREATE_PERMISSION)
}

export type ChargeBlockReason =
  "permission" | "pending" | "cart" | "prices" | "totals" | "location"

export type ChargeGateInput = {
  canCreateSale: boolean
  permissionsLoading: boolean
  lineCount: number
  everyLinePriced: boolean
  totalsValid: boolean
  hasLocation: boolean
  pending: boolean
}

export type ChargeGate = {
  canCharge: boolean
  blockedBy: ChargeBlockReason | null
}

/**
 * Whether the Charge button may run, and why not when it may not (#2007).
 *
 * Permission comes first because it is the one reason the cashier cannot fix by working on the cart: the
 * screen says it up front instead of letting them build a sale and meet a 403 at the last step. Everything
 * else keeps the order it had. While permissions are loading nothing is blocked on them, so a permitted
 * cashier never sees a locked button flash.
 */
export function chargeGate(input: ChargeGateInput): ChargeGate {
  if (!input.permissionsLoading && !input.canCreateSale)
    return { canCharge: false, blockedBy: "permission" }
  if (input.pending) return { canCharge: false, blockedBy: "pending" }
  if (input.lineCount === 0) return { canCharge: false, blockedBy: "cart" }
  if (!input.everyLinePriced) return { canCharge: false, blockedBy: "prices" }
  if (!input.totalsValid) return { canCharge: false, blockedBy: "totals" }
  if (!input.hasLocation) return { canCharge: false, blockedBy: "location" }
  return { canCharge: true, blockedBy: null }
}
