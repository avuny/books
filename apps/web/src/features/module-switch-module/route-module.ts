import type { ProductModuleKey } from "@avuny/contracts/modules"

/**
 * The product module each non-core screen belongs to, keyed by the path segment after the org id
 * (#1080). The sidebar already tells the truth about a module this organization does not have
 * (#1099): it hides an entry whose module is switched off and badges one the plan does not
 * include. A bookmark, a pasted link or a deep link reaches the screen anyway, and the screen then
 * offers a New button whose save the server refuses.
 *
 * This table is what closes that path. A screen that is not listed here is not guarded, so adding
 * one is a line here plus the module it belongs to; the unit test beside this file fails if a key
 * here is not a real product module.
 */
export const ROUTE_MODULE: Readonly<Record<string, ProductModuleKey>> = {
  // Sales. The party screens serve customers, and the gate maps the party group to
  // ["sales", "purchasing"], so a customer screen belongs to sales and a vendor screen to
  // purchasing (#986 is the same defect on those two screens).
  customers: "sales",
  "customer-payments": "sales",
  "sales-orders": "sales",
  "sales-invoices": "sales",
  "sales-credit-notes": "sales",
  "pos-sales": "sales",
  // Purchasing.
  vendors: "purchasing",
  "purchase-orders": "purchasing",
  "vendor-bills": "purchasing",
  "vendor-payments": "purchasing",
  "supplier-credit-notes": "purchasing",
  // Advanced inventory. Transfers is its only screen (registry product:
  // inventory_advanced); without this line a deep link renders the full
  // screen and only the data call is refused (#1272).
  "inventory-transfers": "inventory_advanced",
}

/**
 * The module a screen at `pathname` belongs to, or undefined when the path is not a guarded
 * screen. Only the first segment after the org id counts, so a detail route
 * (`/customers/{id}`) is guarded by the same entry as its list.
 */
export function moduleForPath(
  pathname: string,
  orgId: string
): ProductModuleKey | undefined {
  const prefix = `/organization/${orgId}/`
  if (!pathname.startsWith(prefix)) return undefined
  const segment = pathname.slice(prefix.length).split("/")[0]
  if (!segment) return undefined
  return ROUTE_MODULE[segment]
}
