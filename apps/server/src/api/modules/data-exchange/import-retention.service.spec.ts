import { describe, expect, it } from "vitest"
import { createDataExchangeService, IMPORT_RETENTION_DAYS } from "./data-exchange.service.js"
import type { DataExchangeRepository } from "./data-exchange.types.js"

describe("retention cleanup", () => {
  it("uses a cutoff of 7 days for both steps and returns the counts", async () => {
    const cutoffs: Date[] = []
    const repository = {
      expireAbandonedJobs: async (c: Date) => (cutoffs.push(c), 2),
      deleteStagedRowsOfOldJobs: async (c: Date) => (cutoffs.push(c), 40),
    } as unknown as DataExchangeRepository
    const service = createDataExchangeService({
      repository,
      permissions: { check: async () => false },
      entities: [],
    })
    const now = new Date("2026-11-29T12:00:00Z")
    expect(await service.runRetention(now)).toEqual({ expired: 2, rowsDeleted: 40 })
    expect(IMPORT_RETENTION_DAYS).toBe(7)
    expect(cutoffs.map((c) => c.toISOString())).toEqual(["2026-11-22T12:00:00.000Z", "2026-11-22T12:00:00.000Z"])
  })
})
