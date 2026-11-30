import { beforeEach, describe, expect, it } from "vitest"
import { eq, platformAdmins, platformAuditEvents, sidebarOverrides } from "@avuny/db"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { setSidebarOverride } from "./platform-sidebar-override.service.js"

/**
 * Real transaction proof for the Platform server (issue #284 follow-up).
 * `db.transaction` only runs BEGIN/COMMIT/ROLLBACK when LOCAL_NEON_WS_PORT is set (CI sets it for
 * this job). Without it the callback runs with no transaction and a failure leaves earlier writes.
 * setSidebarOverride writes the override and then the audit row inside one transaction. The audit
 * row fails on an invalid IP address (the column is inet), so the override must not stay behind.
 */
const realTransactions = process.env.LOCAL_NEON_WS_PORT !== undefined

beforeEach(async () => {
  await resetPlatformTables(db)
  await db.delete(sidebarOverrides)
})

describe("platform transactions are atomic (real BEGIN/ROLLBACK)", () => {
  it.skipIf(!realTransactions)(
    "rolls back the override when the audit write in the same transaction fails",
    async () => {
      const [admin] = await db
        .insert(platformAdmins)
        .values({ email: "tx-proof@avuny.dev", name: "Tx Proof", passwordHash: "x".repeat(60) })
        .returning()

      const auditBefore = await db
        .select()
        .from(platformAuditEvents)
        .where(eq(platformAuditEvents.adminId, admin!.id))

      await expect(
        setSidebarOverride(
          db,
          admin!,
          { kind: "option", name: "item", labelEn: "Products", labelAr: null, icon: null, sortOrder: null, hidden: false },
          { ipAddress: "not-an-ip-address", userAgent: null }
        )
      ).rejects.toThrow()

      // Nothing from the failed call stays: no override row and no audit row.
      expect(await db.select().from(sidebarOverrides)).toHaveLength(0)
      const auditAfter = await db
        .select()
        .from(platformAuditEvents)
        .where(eq(platformAuditEvents.adminId, admin!.id))
      expect(auditAfter).toHaveLength(auditBefore.length)
    }
  )

  it.skipIf(!realTransactions)("commits both rows when the call succeeds", async () => {
    const [admin] = await db
      .insert(platformAdmins)
      .values({ email: "tx-ok@avuny.dev", name: "Tx Ok", passwordHash: "x".repeat(60) })
      .returning()
    const res = await setSidebarOverride(
      db,
      admin!,
      { kind: "option", name: "item", labelEn: "Products", labelAr: null, icon: null, sortOrder: null, hidden: false },
      { ipAddress: "10.0.0.1", userAgent: null }
    )
    expect(res.success).toBe(true)
    expect(await db.select().from(sidebarOverrides)).toHaveLength(1)
  })
})
