import { beforeAll, describe, expect, it } from "vitest"
import { parties, salesCreditNotes, salesInvoices, salesOrders } from "@avuny/db"
import { db } from "../../db.js"
import {
  createSalesInvoiceRepository,
  statementCreditSelect,
} from "./sales-invoice.repository.js"
import {
  createOrganization,
  createTestApp,
  createUser,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #1060 batch (sales-invoice): the customer-statement credit select read `number` from
 * both the credit note and the joined invoice, so the generated SQL carried the same
 * output label twice. Both columns now carry explicit aliases, as a defensive
 * convention: one unambiguous label per column, so no consumer that reads rows by
 * label can mix the credit note's number up with the invoice it references.
 *
 * Read the value assertions with their limit, per the earlier #1060 batches: the
 * mapped Drizzle/Neon path maps rows by selected-field position, so duplicate labels
 * do not collapse there and these assertions would pass on the old select too. They
 * are value-shape coverage through the real join, not proof of an old failure. The
 * regression test is the generated-SQL assertion at the bottom: it fails if either
 * alias is removed. A fake-repository unit test cannot see any of this.
 */
describe("sales invoice repository against the database", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("statementSource gives the credit note and its invoice their own numbers", async () => {
    const user = await createUser(t.app, { name: "Statement Sue" })
    const org = await createOrganization(user)

    // Rows inserted directly: the join under test is the statement read, and the
    // create journeys need module/entitlement arrangement this test does not exercise.
    const [party] = await db
      .insert(parties)
      .values({
        orgId: org.id,
        partyType: "ORGANIZATION",
        displayName: "Customer Alpha",
      })
      .returning()
    expect(party).toBeDefined()

    const [order] = await db
      .insert(salesOrders)
      .values({
        orgId: org.id,
        number: "SO-000001",
        partyId: party!.id,
        orderDate: "2026-12-01",
        currency: org.defaultCurrency,
      })
      .returning()
    expect(order).toBeDefined()

    const [invoice] = await db
      .insert(salesInvoices)
      .values({
        orgId: org.id,
        number: "INV-000001",
        salesOrderId: order!.id,
        partyId: party!.id,
        invoiceDate: "2026-12-02",
        dueDate: "2026-12-16",
        currency: org.defaultCurrency,
        subtotalAmount: 10000,
        totalAmount: 10000,
        status: "POSTED",
      })
      .returning()
    expect(invoice).toBeDefined()

    await db.insert(salesCreditNotes).values({
      orgId: org.id,
      number: "CN-000001",
      salesInvoiceId: invoice!.id,
      partyId: party!.id,
      creditDate: "2026-12-03",
      reason: "Returned goods",
      currency: org.defaultCurrency,
      netAmount: 2500,
      totalAmount: 2500,
      status: "POSTED",
    })

    const statement = await createSalesInvoiceRepository({ db }).statementSource(
      org.id,
      party!.id
    )
    expect(statement).not.toBeNull()
    expect(statement!.partyName).toBe("Customer Alpha")

    const credit = statement!.rows.find((r) => r.kind === "CREDIT_NOTE")
    expect(credit).toBeDefined()
    expect(credit!.number).not.toBe(credit!.reference)
    expect(credit).toMatchObject({
      number: "CN-000001",
      reference: "INV-000001",
      amount: "2500",
    })
  })

  it("the generated SQL carries an explicit alias for both number columns", () => {
    // Built from the repository's own select object (not a copy), so removing an
    // alias from the repository fails this. toSQL() renders without executing.
    const sqlText = db
      .select(statementCreditSelect)
      .from(salesCreditNotes)
      .toSQL().sql
    for (const alias of ["credit_note_number", "invoice_number"]) {
      expect(sqlText).toContain(`as "${alias}"`)
    }
  })
})
