import { beforeAll, describe, expect, it } from "vitest"
import { organizationEntitlementOverrides } from "@avuny/db"
import { recomputeEntitlements } from "@avuny/entitlements"

import { db } from "../../db.js"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

const KEY = "feature.route_test"

type ListBody = { features: { key: string; state: string }[] }

describe(
  "organization feature routes (integration)",
  { timeout: 120_000 },
  () => {
    let t: TestApp
    let orgId: string
    let owner: Awaited<ReturnType<typeof createUserWithOrganization>>["owner"]
    const base = () => `/organizationFeature/organizations/${orgId}/features`

    beforeAll(async () => {
      t = await createTestApp()
      const made = await createUserWithOrganization(t.app)
      orgId = made.org.id
      owner = made.owner
    })

    it("refuses a feature the plan does not include", async () => {
      const res = await owner.api.put(`${base()}/${KEY}`, {
        json: { enabled: true },
      })
      expectFailure(res, 409)
    })

    it("lists, switches off and switches on an entitled feature", async () => {
      await db.insert(organizationEntitlementOverrides).values({
        orgId,
        key: KEY,
        kind: "feature",
        value: true,
        reason: "route test",
      })
      await recomputeEntitlements(db, orgId, { cause: "test" })

      const listed = expectOk(await owner.api.get<ListBody>(base()))
      expect(listed.features.find((f) => f.key === KEY)?.state).toBe("enabled")

      const off = expectOk(
        await owner.api.put<ListBody>(`${base()}/${KEY}`, {
          json: { enabled: false },
        })
      )
      expect(off.features.find((f) => f.key === KEY)?.state).toBe("off")

      const on = expectOk(
        await owner.api.put<ListBody>(`${base()}/${KEY}`, {
          json: { enabled: true },
        })
      )
      expect(on.features.find((f) => f.key === KEY)?.state).toBe("enabled")
    })
  }
)

