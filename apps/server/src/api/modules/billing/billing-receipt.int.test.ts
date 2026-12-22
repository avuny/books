import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { invoices, organizations, plans } from "@avuny/db"
import { db } from "../../db.js"
import { getBillingReceipt, receiptSelect } from "./billing.service.js"
import {
  createTestApp,
  createUserWithOrganization,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #1060 batch (billing): the receipt select read `name` from both the joined plan and
 * the joined organization, so the generated SQL carried the same output label twice.
 * Both columns now carry explicit aliases, as a defensive convention: one unambiguous
 * label per column, so no consumer that reads rows by label can mix the plan's name up
 * with the buying organization's.
 *
 * Read the value assertions with their limit, per the earlier #1060 batches: the mapped
 * Drizzle/Neon path maps rows by selected-field position, so duplicate labels do not
 * collapse there and these assertions would pass on the old select too. They are
 * value-shape coverage through the real join, not proof of an old failure. The regression
 * test is the generated-SQL assertion at the bottom: it fails if either alias is removed.
 * A fake-repository unit test cannot see any of this.
 */
describe("billing receipt against the database", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("getBillingReceipt gives the plan and the buying organization their own names", async () => {
    const { org } = await createUserWithOrganization(t.app)
    const [orgRow] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, org.id))
    expect(orgRow).toBeDefined()

    const tag = Date.now()
    const planName = `Receipt Plan ${tag}`
    const [plan] = await db
      .insert(plans)
      .values({
        code: `receipt_${tag}`,
        name: planName,
        tier: 5,
        isPublic: false,
        isPurchasable: false,
      })
      .returning()
    const [invoice] = await db
      .insert(invoices)
      .values({
        orgId: org.id,
        planId: plan!.id,
        number: `INV-${tag}`,
        status: "paid",
        currency: "EGP",
        subtotalMinor: 90000,
        taxMinor: 0,
        totalMinor: 90000,
        amountPaidMinor: 90000,
        issuedAt: new Date(),
        paidAt: new Date(),
      })
      .returning()

    const receipt = await getBillingReceipt(db, org.id, invoice!.id)
    if (!receipt.success) throw new Error(receipt.error)
    expect(receipt.data.planName).toBe(planName)
    expect(receipt.data.buyer.name).toBe(orgRow!.name)
    expect(receipt.data.buyer.code).toBe(orgRow!.code)
    expect(receipt.data.planName).not.toBe(receipt.data.buyer.name)
  })

  it("the generated SQL carries an explicit alias for every joined column", () => {
    // Built from the service's own select object (not a copy), so removing an
    // alias from the service fails this. toSQL() renders without executing.
    const sqlText = db.select(receiptSelect).from(invoices).toSQL().sql
    for (const alias of ["plan_name", "org_name", "org_code"]) {
      expect(sqlText).toContain(`as "${alias}"`)
    }
  })
})
