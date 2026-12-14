import { beforeAll, describe, expect, it } from "vitest"
import type { DashboardWidgetResponse } from "@avuny/contracts"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  organizationEntitlementOverrides,
  organizationModules,
  salesInvoices,
  salesOrders,
  vendorBills,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * TEST-PLAN W14 on a real database: recent activity lists only POSTED documents, newest posted first
 * across types, capped at 10, with the invoice counterparty from its snapshot and money as the document
 * total in minor units. Drafts and reversed documents never appear.
 */
describe(
  "dashboard recent activity on real rows (integration)",
  { timeout: 120_000 },
  () => {
    let t: TestApp
    let db: typeof import("../../db.js").db

    beforeAll(async () => {
      t = await createTestApp()
      db = (await import("../../db.js")).db
    })

    it("lists the 10 newest posted documents across types and skips drafts and reversed ones", async () => {
      const { owner, org } = await createUserWithOrganization(t.app)
      for (const key of ["module.sales", "module.purchasing"] as const) {
        await db
          .insert(organizationEntitlementOverrides)
          .values({
            orgId: org.id,
            key,
            kind: "module",
            value: true,
            reason: "dashboard test",
          })
        await db
          .insert(organizationModules)
          .values({ orgId: org.id, moduleKey: key, enabled: true })
      }
      await recomputeEntitlements(db, org.id, { cause: "dashboard_test" })

      const customer = expectOk(
        await owner.api.post<{ id: string }>(
          `/party/organizations/${org.id}/parties`,
          {
            json: {
              partyType: "ORGANIZATION",
              displayName: "Activity Customer",
              legalName: "Activity Customer Ltd",
              roles: ["CUSTOMER"],
            },
          }
        ),
        201
      )
      const vendor = expectOk(
        await owner.api.post<{ id: string }>(
          `/party/organizations/${org.id}/parties`,
          {
            json: {
              partyType: "ORGANIZATION",
              displayName: "Activity Vendor",
              legalName: "Activity Vendor Ltd",
              roles: ["VENDOR"],
            },
          }
        ),
        201
      )
      const [order] = await db
        .insert(salesOrders)
        .values({
          orgId: org.id,
          number: "SO-000001",
          partyId: customer.id,
          orderDate: "2020-01-01",
          currency: org.defaultCurrency,
        })
        .returning()

      const at = (minute: number) => new Date(Date.UTC(2020, 0, 1, 10, minute))
      const invoice = (
        n: number,
        o: {
          status?: "DRAFT" | "POSTED" | "REVERSED"
          minute: number
          subtotal: number
          tax?: number
        }
      ) => ({
        orgId: org.id,
        number: `INV-${String(n).padStart(6, "0")}`,
        salesOrderId: order!.id,
        partyId: customer.id,
        customerNameSnapshot: "Activity Customer Ltd",
        invoiceDate: "2020-01-01",
        dueDate: "2020-01-01",
        currency: org.defaultCurrency,
        subtotalAmount: o.subtotal,
        taxAmount: o.tax ?? 0,
        totalAmount: o.subtotal + (o.tax ?? 0),
        status: o.status ?? "POSTED",
        postedAt: at(o.minute),
      })
      // 11 posted invoices at minutes 1..11, plus a draft and a reversed one with the newest times.
      const posted = Array.from({ length: 11 }, (_, i) =>
        invoice(i + 1, { minute: i + 1, subtotal: 1000 * (i + 1), tax: 100 })
      )
      await db
        .insert(salesInvoices)
        .values([
          ...posted,
          invoice(12, { status: "DRAFT", minute: 40, subtotal: 5 }),
          invoice(13, { status: "REVERSED", minute: 41, subtotal: 6 }),
        ])
      // One posted bill newer than every invoice, one draft bill.
      await db.insert(vendorBills).values([
        {
          orgId: org.id,
          partyId: vendor.id,
          number: "BILL-000001",
          invoiceDate: "2020-01-01",
          dueDate: "2020-01-01",
          currency: org.defaultCurrency,
          subtotalAmount: 2500,
          taxAmount: 0,
          totalAmount: 2500,
          status: "POSTED",
          postedAt: at(30),
        },
        {
          orgId: org.id,
          partyId: vendor.id,
          number: "BILL-000002",
          invoiceDate: "2020-01-01",
          dueDate: "2020-01-01",
          currency: org.defaultCurrency,
          subtotalAmount: 9,
          taxAmount: 0,
          totalAmount: 9,
          status: "DRAFT",
          postedAt: at(50),
        },
      ])

      const widget = expectOk(
        await owner.api.get<DashboardWidgetResponse>(
          `/dashboard/organizations/${org.id}/widgets/recent_activity`
        ),
        200
      )
      const rows = (
        widget.data as {
          rows: {
            type: string
            number: string
            amount: string | null
            counterparty: string | null
          }[]
        }
      ).rows
      expect(rows).toHaveLength(10)
      // Bill first (minute 30), then invoices 11 down to 3 (minutes 11..3). Draft and reversed are absent.
      expect(rows.map((r) => r.number)).toEqual([
        "BILL-000001",
        ...Array.from(
          { length: 9 },
          (_, i) => `INV-${String(11 - i).padStart(6, "0")}`
        ),
      ])
      expect(rows[0]).toMatchObject({
        type: "vendor_bill",
        amount: "2500",
        counterparty: null,
      })
      expect(rows[1]).toMatchObject({
        type: "sales_invoice",
        amount: "11100",
        counterparty: "Activity Customer Ltd",
      })
      expect(
        rows.some(
          (r) =>
            r.number === "INV-000012" ||
            r.number === "INV-000013" ||
            r.number === "BILL-000002"
        )
      ).toBe(false)
    })
  }
)
