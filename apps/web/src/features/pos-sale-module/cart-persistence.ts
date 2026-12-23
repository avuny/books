// UI + validation only. No i18n, API, auth or navigation knowledge.

/**
 * The preserved POS cart (#624 criteria 3 and 4).
 *
 * A non-empty cart used to live only in React state, so a reload, a crashed tab or a
 * navigation the shell guard could not intercept lost it without a word. This keeps it on
 * the device instead, next to the shell's saved mode preference, and follows the same rules
 * that file already set (`workspace-module/lib/mode-preference.ts`):
 *
 * - Keyed by member + organization, so a shared terminal never leaks one cashier's cart to
 *   another and switching organization never carries a cart across. No member id, no read
 *   and no write: there is no unkeyed fallback key.
 * - Storage is best-effort. Private mode and quota errors are swallowed, never thrown into
 *   the screen; a broken saved cart must not break the sale screen.
 * - Versioned payload and versioned key, so a future shape change migrates or discards
 *   instead of misreading an old value.
 *
 * A preserved cart is not a sale and never becomes one: it carries the lines and the stock
 * location the cashier had chosen, nothing else. The idempotency key is deliberately not
 * saved, because a key belongs to a charge attempt that may already exist on the server, and
 * a restored cart must not resume that attempt with a fresh one (see #1613).
 *
 * What this file cannot decide is whether the context that would post the cart still exists:
 * the screen checks the saved stock location against the organization's current locations and
 * drops the cart, out loud, when it does not.
 */

import { parseMoney, parseQty, type CartLine } from "./cart"

export type CartStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">

/** Bumped when the stored payload shape changes; a mismatch is discarded, never guessed at. */
const CART_PAYLOAD_VERSION = 1

/** A cart line as stored. Every field is a string, exactly like the live cart. */
const LINE_FIELDS = [
  "key",
  "itemId",
  "name",
  "unitId",
  "unitLabel",
  "qty",
  "price",
  "discount",
] as const

export type StoredCart = {
  cart: CartLine[]
  warehouseId: string
  locationId: string
  /** Lines the stored payload had and this reader refused. Never silently repaired. */
  dropped: number
}

export function cartStorageKey(memberId: string, orgId: string): string {
  return `avuny:pos-cart:v${CART_PAYLOAD_VERSION}:${memberId}:${orgId}`
}

const isString = (v: unknown): v is string => typeof v === "string"

/**
 * One stored line, or null when it cannot be trusted.
 *
 * The rules are the screen's own: a quantity must be a positive plain decimal, a price and a
 * discount must be plain amounts when present (an empty price is the live "no selling price"
 * state, not a corrupt line), and every text field must be a string. A line that fails any of
 * them is dropped rather than repaired, because a repaired line is a wrong price on a receipt.
 */
export function readStoredLine(raw: unknown, digits: number): CartLine | null {
  if (!raw || typeof raw !== "object") return null
  const row = raw as Record<string, unknown>
  for (const field of LINE_FIELDS) if (!isString(row[field])) return null
  const line = row as unknown as CartLine
  if (parseQty(line.qty) === null) return null
  if (line.price !== "" && parseMoney(line.price, digits) === null) return null
  if (line.discount !== "" && parseMoney(line.discount, digits) === null)
    return null
  return {
    key: line.key,
    itemId: line.itemId,
    name: line.name,
    unitId: line.unitId,
    unitLabel: line.unitLabel,
    qty: line.qty,
    price: line.price,
    discount: line.discount,
  }
}

/**
 * The saved cart for this member in this organization, or null when there is none this
 * version can read. `digits` is the organization currency's decimal places, the same value
 * the screen validates its live lines with.
 */
export function readCart(
  storage: CartStorage | null | undefined,
  memberId: string | undefined,
  orgId: string,
  digits: number
): StoredCart | null {
  if (!storage || !memberId) return null
  let parsed: unknown
  try {
    const raw = storage.getItem(cartStorageKey(memberId, orgId))
    if (!raw) return null
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== "object") return null
  const payload = parsed as Record<string, unknown>
  if (payload.version !== CART_PAYLOAD_VERSION) return null
  if (!Array.isArray(payload.cart)) return null

  const cart: CartLine[] = []
  let dropped = 0
  for (const raw of payload.cart) {
    const line = readStoredLine(raw, digits)
    if (line) cart.push(line)
    else dropped += 1
  }
  return {
    cart,
    warehouseId: isString(payload.warehouseId) ? payload.warehouseId : "",
    locationId: isString(payload.locationId) ? payload.locationId : "",
    dropped,
  }
}

/** Save the cart. An empty cart clears instead of storing an empty shell. */
export function writeCart(
  storage: CartStorage | null | undefined,
  memberId: string | undefined,
  orgId: string,
  cart: readonly CartLine[],
  warehouseId: string,
  locationId: string
): boolean {
  if (!storage || !memberId) return false
  if (cart.length === 0) {
    clearCart(storage, memberId, orgId)
    return false
  }
  try {
    storage.setItem(
      cartStorageKey(memberId, orgId),
      JSON.stringify({
        version: CART_PAYLOAD_VERSION,
        cart,
        warehouseId,
        locationId,
      })
    )
    return true
  } catch {
    return false
  }
}

export function clearCart(
  storage: CartStorage | null | undefined,
  memberId: string | undefined,
  orgId: string
): void {
  if (!storage || !memberId) return
  try {
    storage.removeItem(cartStorageKey(memberId, orgId))
  } catch {
    // A cart that cannot be cleared is still not a cart we restore into a wrong context.
  }
}

/**
 * Whether a restored cart can still be charged from the organization's current locations.
 *
 * The cart is only ever charged from one stock location. If that location is gone — the
 * warehouse was archived, the branch moved, the member's reach changed — the cart cannot post
 * the sale it was holding, so it is dropped rather than restored into whatever location
 * happens to be first. An empty saved location means the payload carried none, which is the
 * same answer for a different reason.
 */
export function restoredCartFitsContext(
  stored: Pick<StoredCart, "locationId">,
  availableLocationIds: readonly string[]
): boolean {
  if (!stored.locationId) return false
  return availableLocationIds.includes(stored.locationId)
}

/**
 * What a saved cart should become once the organization's current locations are known.
 *
 * This is the decision the screen must not improvise at the point it is about to charge: keep
 * it here, pure, so the restore-then-drop path is proven by a test rather than by reading the
 * component. `none` means there was nothing saved; `drop` means something was saved and cannot
 * be posted in this context, which the caller must say out loud.
 */
/**
 * Whether the location list can be trusted yet. Three states, because two of them are not the
 * same answer: `pending` and `failed` both mean "we do not know", while `ready` means the list
 * is the organization's real answer, so an empty one is a genuine "nowhere to post this sale".
 *
 * Collapsing them is how a restore destroys a good cart: treating a pending list as empty drops
 * it, and treating a failed list as empty does the same on a bad connection.
 */
export type LocationReadiness = "pending" | "failed" | "ready"

export type RestoreOutcome =
  | { action: "none" }
  /** The list is not trustworthy yet: touch nothing, decide later. */
  | { action: "wait" }
  | {
      action: "restore"
      cart: CartLine[]
      warehouseId: string
      locationId: string
      /** Lines the saved payload had and the reader refused. */
      dropped: number
    }
  | { action: "drop"; dropped: number }

/** The warehouse a saved cart has to be checked against, or null when the payload named none. */
export function restoreTargetWarehouse(
  stored: Pick<StoredCart, "warehouseId"> | null
): string | null {
  if (!stored || !stored.warehouseId) return null
  return stored.warehouseId
}

/**
 * What the restore knows about the cart's warehouse, before it may decide anything about the cart.
 *
 * Three answers, because two of them are not the same (#1912). `wait` means the screen has not caught
 * up yet - the list is still loading, or the saved warehouse is in the list but not yet selected - so
 * the location list in hand is another warehouse's answer. `drop` means the cart's warehouse is not in
 * the organization's list at all: the screen will never catch up, so waiting is not patience, it is a
 * cart that is never restored, never dropped and never announced.
 *
 * Before this existed, a cart parked in a warehouse that had since been archived left the register
 * empty with no notice, on every load, and its payload in storage forever.
 */
export type WarehouseGate = "decide" | "wait" | "drop"

export function restoreWarehouseGate(
  stored: Pick<StoredCart, "warehouseId"> | null,
  activeWarehouse: string,
  availableWarehouseIds: readonly string[],
  warehouseReadiness: LocationReadiness
): WarehouseGate {
  const target = restoreTargetWarehouse(stored)
  if (target === null) return "decide"
  // A list that is loading or failed says nothing about whether this warehouse still exists.
  if (warehouseReadiness !== "ready") return "wait"
  if (target === activeWarehouse) return "decide"
  return availableWarehouseIds.includes(target) ? "wait" : "drop"
}

export function restoreOutcome(
  stored: StoredCart | null,
  availableLocationIds: readonly string[],
  readiness: LocationReadiness
): RestoreOutcome {
  if (!stored) return { action: "none" }
  if (readiness !== "ready") return { action: "wait" }
  if (stored.cart.length === 0)
    return { action: "drop", dropped: stored.dropped }
  if (!restoredCartFitsContext(stored, availableLocationIds))
    return { action: "drop", dropped: stored.dropped }
  return {
    action: "restore",
    cart: stored.cart,
    warehouseId: stored.warehouseId,
    locationId: stored.locationId,
    dropped: stored.dropped,
  }
}
