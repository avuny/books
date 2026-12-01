import { beforeAll, describe, expect, it } from "vitest"
import { createTestApp, createUserWithOrganization, type TestApp } from "../../test-support/index.js"
import { createReconciliationRepository, MAX_PASSED_LINES, type NewReconciliationLine } from "./reconciliation.repository.js"

const line = (over: Partial<NewReconciliationLine>): NewReconciliationLine => ({
  check: "QUANTITY",
  state: "PASSED",
  rowNo: 1,
  itemId: null,
  warehouseId: null,
  locationId: null,
  expected: "10",
  posted: "10",
  reason: null,
  ...over,
})

/** Append only storage of reconciliation runs, on a real database. */
describe("reconciliation repository (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  it("stores runs, returns the newest with problems first, keeps every problem line and caps passed lines", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const repo = createReconciliationRepository(db)
    const subjectId = crypto.randomUUID()
    expect(await repo.latestRun(org.id, "IMPORT_JOB", subjectId)).toBeNull()

    await repo.insertRun({ orgId: org.id, subjectType: "IMPORT_JOB", subjectId, kind: "OPENING_STOCK", status: "PASSED", checkedBy: owner.id, rowsChecked: 1, lines: [line({})] })
    const many = Array.from({ length: MAX_PASSED_LINES + 5 }, (_, i) => line({ rowNo: i + 1 }))
    const bad = line({ rowNo: 9999, state: "MISMATCH", check: "VALUE", expected: "90", posted: "50", reason: "value differs" })
    const nv = line({ rowNo: 9998, state: "NOT_VERIFIED", check: "LEDGER", expected: null, posted: null, reason: "no entry" })
    await repo.insertRun({ orgId: org.id, subjectType: "IMPORT_JOB", subjectId, kind: "OPENING_STOCK", status: "MISMATCH", checkedBy: owner.id, rowsChecked: many.length + 2, lines: [...many, bad, nv] })

    const latest = await repo.latestRun(org.id, "IMPORT_JOB", subjectId)
    expect(latest?.status).toBe("MISMATCH")
    expect(latest?.passedCount).toBe(MAX_PASSED_LINES + 5)
    expect(latest?.mismatchCount).toBe(1)
    expect(latest?.notVerifiedCount).toBe(1)
    expect(latest?.linesStored).toBe(MAX_PASSED_LINES + 2)
    expect(latest?.lines[0]).toMatchObject({ state: "MISMATCH", rowNo: 9999 })
    expect(latest?.lines[1]).toMatchObject({ state: "NOT_VERIFIED" })

    const other = await createUserWithOrganization(t.app)
    expect(await repo.latestRun(other.org.id, "IMPORT_JOB", subjectId)).toBeNull()
  })
})
