import { beforeAll, describe, expect, it } from "vitest"
import type { SidebarDto } from "@avuny/contracts"
import { recomputeEntitlements } from "@avuny/entitlements"

import { db } from "../../db.js"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  setModuleOverride,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #1080, criterion 3 and criterion 4 at the payload level.
 *
 * The issue reports a new Free organization whose sidebar presents Customers, Vendors, Sales
 * invoices and Purchase orders as ordinary entries while the API refuses the save. Three paths
 * decide that today, each with its own rule:
 *
 *   - `resolveEntitlements` writes a state for every module: `locked` when the plan does not
 *     include it (`packages/entitlements/src/resolver.ts`).
 *   - the sidebar turns `locked` into `locked: { module, plan }` and drops `off` entirely
 *     (`sidebar.service.ts`, `showLocked` in `product-modules.ts`).
 *   - the web renders a locked option as a link to Settings > Modules instead of the route
 *     (`org-dashboard-sidebar.tsx`).
 *
 * The issue's own correction says sales is *absent* from the resolved set. On this code it is
 * `locked`. These tests decide which is true on a real payload, and they fail loudly if a
 * module-gated option is ever served as a usable entry while its module is not enabled — which is
 * the shape of the reported defect, wherever it turns out to live.
 *
 * What they do NOT prove: that the screen looks right. A payload assertion is the first half of
 * criterion 3; the visible-state half still needs the app.
 */
describe("sidebar module state for a new organization (#1080)", { timeout: 120_000 }, () => {
  let t: TestApp
  // The router mounts at /sidebar and the route path carries the org: /sidebar/{orgId}/sidebar,
  // the same shape the web client calls (/api/sidebar/{orgId}/sidebar).
  const base = (orgId: string) => `/sidebar/${orgId}/sidebar`

  /** Options whose registry spec sets `requiresModuleEnabled` and whose module is sales or purchasing. */
  const GATED = ["customer", "salesInvoice", "vendor", "purchaseOrder"] as const
  /** Inventory is on for a Free organization, so this option is the control: present and unlocked. */
  const CONTROL = "item"

  const options = (dto: SidebarDto) => dto.flatMap((heading) => heading.options)
  const find = (dto: SidebarDto, name: string) =>
    options(dto).find((option) => option.name === name)

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("never serves a module-gated option as usable while its module is not enabled", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    // The Free plan's resolved set, applied the way the product applies it: inventory and tax in,
    // sales and purchasing out. The override is the same lever the Modules screen pulls.
    await setModuleOverride(org.id, "module.inventory", true, "sidebar #1080 test")
    await setModuleOverride(org.id, "module.tax", true, "sidebar #1080 test")
    await recomputeEntitlements(db, org.id, { cause: "sidebar_1080_free" })

    const dto = expectOk(await owner.api.get<SidebarDto>(base(org.id)), 200)

    // The control first: the payload can express "present and usable", so a missing lock below is
    // not just an empty sidebar. Without this the test would pass on a sidebar that returns nothing.
    const control = find(dto, CONTROL)
    expect(control).toBeDefined()
    expect(control!.locked).toBeUndefined()

    // Then the rule: every gated option is either absent, or present and marked locked with the
    // module named. "Present and unlocked" is the reported defect and must not appear.
    for (const name of GATED) {
      const option = find(dto, name)
      if (!option) continue
      expect(
        option.locked,
        `${name} is served as a usable entry while its module is not enabled (#1080)`
      ).toBeDefined()
      expect(option.locked!.module).toMatch(/^(sales|purchasing)$/)
    }
  })

  it("unlocks the same options once the module is switched on, and names the plan before that", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await setModuleOverride(org.id, "module.inventory", true, "sidebar #1080 test")
    await setModuleOverride(org.id, "module.tax", true, "sidebar #1080 test")
    await recomputeEntitlements(db, org.id, { cause: "sidebar_1080_off" })

    const before = expectOk(await owner.api.get<SidebarDto>(base(org.id)), 200)
    const lockedCustomer = find(before, "customer")
    // Either the option is a locked signpost that names a plan, or it is not served at all; both
    // are honest, and the issue allows either. What must not happen is an unlocked entry.
    if (lockedCustomer) {
      expect(lockedCustomer.locked).toBeDefined()
      expect(lockedCustomer.locked!.plan).toBeTruthy()
    }

    // Switch sales on the way the Modules screen does, then recompute.
    await setModuleOverride(org.id, "module.sales", true, "sidebar #1080 test")
    await recomputeEntitlements(db, org.id, { cause: "sidebar_1080_sales_on" })

    const after = expectOk(await owner.api.get<SidebarDto>(base(org.id)), 200)
    const customer = find(after, "customer")
    expect(customer, "customer is served once sales is on").toBeDefined()
    expect(customer!.locked).toBeUndefined()
  })
})
