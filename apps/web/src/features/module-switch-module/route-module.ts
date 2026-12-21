import type { ProductModuleKey } from "@avuny/contracts/modules"
import { SIDEBAR_TREE } from "@avuny/contracts/sidebar"

/**
 * The product module(s) each non-core screen belongs to, keyed by the org-relative path
 * (#1080, #1251). The sidebar already tells the truth about a module this organization does not
 * have (#1099): it hides an entry whose module is switched off and badges one the plan does not
 * include. A bookmark, a pasted link or a deep link reaches the screen anyway, and the screen then
 * offers a New button whose save the server refuses.
 *
 * This map closes that path, and it is derived, not hand-kept (#1251): every sidebar option the
 * registry marks `requiresModuleEnabled` contributes its path and product, so a screen added to
 * the registry is guarded the day it appears. The hand-kept table this replaces guarded twelve
 * screens and silently left items, warehouses, HR, CRM and the rest open on a deep link.
 *
 * Two kinds of entry cannot come from the registry and are spelled out below:
 *
 * - The party screens. The registry gives customers to sales and vendors to purchasing, but the
 *   server gate maps the shared party group to ["sales", "purchasing"] — the role is in the body,
 *   not the path — so a sales-only organization is served /vendors and a purchasing-only one
 *   /customers. The panel follows the server: both screens resolve to the union, and the guard
 *   refuses only when every module in the list is refused.
 * - Screens with no sidebar entry. Their values are the server gate's (`MODULE_ROUTE_GROUPS` in
 *   apps/server), including its unions for data exchange and payment terms.
 *
 * A screen that is in neither place is not guarded. The unit test beside this file walks the
 * route directories and fails when a routed screen is neither guarded nor named core, so adding
 * a screen without a module is a red test rather than a silent hole.
 */
const PARTY_MODULES: readonly ProductModuleKey[] = ["sales", "purchasing"]

const EXTRA_ROUTE_MODULES: Readonly<
  Record<string, readonly ProductModuleKey[]>
> = {
  // No sidebar entry; server gate values.
  "pos-sales": ["sales"],
  "supplier-credit-notes": ["purchasing"],
  data: ["inventory", "sales", "purchasing", "accounting"],
  "payment-terms": ["purchasing", "sales"],
  "crm/pipeline": ["crm"],
  // #1936: the AR report screens, first of them the customer statement. They read receivables from
  // sales invoices, so the server gate's module for them is sales. Keyed by the first path segment,
  // which is what the guard and its test resolve.
  "ar-reports": ["sales"],
  "hr/org-chart": ["hr_core"],
}

export const ROUTE_MODULES: Readonly<
  Record<string, readonly ProductModuleKey[]>
> = {
  ...Object.fromEntries(
    SIDEBAR_TREE.flatMap((heading) =>
      heading.options
        .filter((option) => option.requiresModuleEnabled)
        .map((option) => [
          option.path.replace(/^\//, ""),
          [option.product] as readonly ProductModuleKey[],
        ])
    )
  ),
  ...EXTRA_ROUTE_MODULES,
  // The party union wins over the registry's one-sided products (see above).
  customers: PARTY_MODULES,
  vendors: PARTY_MODULES,
}

/**
 * The modules a screen at `pathname` belongs to, or undefined when the path is not a guarded
 * screen. The longest matching org-relative prefix wins, so `crm/leads/{id}` and
 * `hr/attendance` resolve by their subpath while `customers/{id}` resolves by its first
 * segment. A match must end on a segment boundary: `items-archive` is not `items`.
 */
export function modulesForPath(
  pathname: string,
  orgId: string
): readonly ProductModuleKey[] | undefined {
  const prefix = `/organization/${orgId}/`
  if (!pathname.startsWith(prefix)) return undefined
  const rest = pathname.slice(prefix.length)
  if (!rest) return undefined
  let best: string | undefined
  for (const key of Object.keys(ROUTE_MODULES)) {
    if (rest !== key && !rest.startsWith(`${key}/`)) continue
    if (!best || key.length > best.length) best = key
  }
  return best ? ROUTE_MODULES[best] : undefined
}
