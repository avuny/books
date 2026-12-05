import { beforeAll, describe, expect, it } from "vitest"
import { DataExchangeErrorCode } from "@avuny/contracts"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  type TestApp,
} from "../../test-support/index.js"
import { createDataExchangeRepository } from "./data-exchange.repository.js"

// AC10: changing the mapping after validation makes the validation stale, and
// `start` refuses with IMPORT_VALIDATION_STALE until the job is validated again.
describe("import validation staleness (integration)", () => {
  let t: TestApp
  let repo: ReturnType<typeof createDataExchangeRepository>

  beforeAll(async () => {
    t = await createTestApp()
    const db = (await import("../../db.js")).db
    repo = createDataExchangeRepository({ db })
  })

  it("start refuses a mapping changed after validation", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const job = await repo.insertJob({
      orgId: org.id,
      createdBy: owner.id,
      entity: "unit",
      lockKey: "unit",
      status: "READY",
      mappingVersion: 2,
      validatedMappingVersion: 1,
    } as never)

    expectFailure(
      await owner.api.post(`/dataExchange/organizations/${org.id}/data-exchange/imports/${job.id}/start`, { json: {} }),
      409,
      DataExchangeErrorCode.IMPORT_VALIDATION_STALE
    )
  })
})
