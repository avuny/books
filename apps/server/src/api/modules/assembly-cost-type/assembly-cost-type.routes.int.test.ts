import { beforeAll, describe, expect, it } from "vitest"
import type { AssemblyCostTypeDto, AssemblyCostTypeListResponse } from "@avuny/contracts/assembly-cost-type"
import { AssemblyCostTypeErrorCode } from "@avuny/contracts/assembly-cost-type"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

describe("assembly-cost-type routes (integration)", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("rejects unauthenticated requests", async () => {
    const base = "/assemblyCostType/organizations/00000000-0000-0000-0000-000000000000/assembly-cost-types"
    expectFailure(await t.anonymous.get(base), 401)
    expectFailure(await t.anonymous.post(base, { json: {} }), 401)
  })

  it("seeds defaults lazily, then creates, updates and rejects duplicates and default deletes", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/assemblyCostType/organizations/${org.id}/assembly-cost-types`

    const list = expectOk(await owner.api.get<AssemblyCostTypeListResponse>(base), 200)
    expect(list.items.length).toBeGreaterThanOrEqual(2)
    expect(list.items.every((i) => i.isDefault)).toBe(true)
    const seeded = list.items[0]!

    const created = expectOk(
      await owner.api.post<AssemblyCostTypeDto>(base, {
        json: { name: "Packing", kind: "SERVICE", defaultRateMinor: "1500", unitLabel: "hour" },
      }),
      201
    )
    expect(created).toMatchObject({ name: "Packing", kind: "SERVICE", defaultRateMinor: "1500", isDefault: false, isActive: true })

    expectFailure(
      await owner.api.post(base, { json: { name: "packing", kind: "OTHER" } }),
      409,
      AssemblyCostTypeErrorCode.ASSEMBLY_COST_TYPE_NAME_TAKEN
    )

    const renamed = expectOk(
      await owner.api.patch<AssemblyCostTypeDto>(`${base}/${created.id}`, { json: { name: "Packing service" } }),
      200
    )
    expect(renamed.name).toBe("Packing service")

    const deactivated = expectOk(
      await owner.api.patch<AssemblyCostTypeDto>(`${base}/${created.id}`, { json: { isActive: false } }),
      200
    )
    expect(deactivated.isActive).toBe(false)

    expectFailure(
      await owner.api.delete(`${base}/${seeded.id}`),
      409,
      AssemblyCostTypeErrorCode.ASSEMBLY_COST_TYPE_DEFAULT_PROTECTED
    )

    expectOk(await owner.api.delete<{ id: string }>(`${base}/${created.id}`), 200)
    const after = expectOk(await owner.api.get<AssemblyCostTypeListResponse>(`${base}?includeInactive=true`), 200)
    expect(after.items.some((i) => i.id === created.id)).toBe(false)
  })

  it("seeds exactly the two defaults once, however many times the list is read (Q12 idempotence)", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/assemblyCostType/organizations/${org.id}/assembly-cost-types`
    const first = expectOk(await owner.api.get<AssemblyCostTypeListResponse>(base), 200)
    const second = expectOk(await owner.api.get<AssemblyCostTypeListResponse>(base), 200)
    const third = expectOk(await owner.api.get<AssemblyCostTypeListResponse>(`${base}?includeInactive=true`), 200)
    expect(first.items.map((i) => i.name).sort()).toEqual(["Labor", "Overhead"])
    expect(second.items.map((i) => i.id).sort()).toEqual(first.items.map((i) => i.id).sort())
    expect(third.items.map((i) => i.id).sort()).toEqual(first.items.map((i) => i.id).sort())
  })

  it("does not leak cost types across organizations", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    const created = expectOk(
      await a.owner.api.post<AssemblyCostTypeDto>(`/assemblyCostType/organizations/${a.org.id}/assembly-cost-types`, {
        json: { name: "Only for A", kind: "OTHER" },
      }),
      201
    )
    const res = await b.owner.api.patch(`/assemblyCostType/organizations/${b.org.id}/assembly-cost-types/${created.id}`, {
      json: { name: "Hijack" },
    })
    expectFailure(res, 404, AssemblyCostTypeErrorCode.ASSEMBLY_COST_TYPE_NOT_FOUND)
  })

  it("validates the body with 422", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    expectFailure(
      await owner.api.post(`/assemblyCostType/organizations/${org.id}/assembly-cost-types`, { json: { name: "" } }),
      422
    )
  })
})
