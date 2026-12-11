import { Hono, type MiddlewareHandler } from "hono"
import { describe, expect, it, vi } from "vitest"
import { fail, ok } from "@avuny/utils"
import { OperationalBranchErrorCode, RoleErrorCode } from "@avuny/contracts"
import { createOperationalBranchRoutes } from "../hono-routes/index.js"
import { BRANCH_ID, ORG } from "../testing.js"

const ACTOR = "user-1"
const requireAuth: MiddlewareHandler = async (c, next) => {
  c.set("user", { id: ACTOR })
  await next()
}

const dto = {
  id: BRANCH_ID,
  code: "BR-01",
  nameEn: "Downtown",
  nameAr: "وسط البلد",
  type: "store",
  status: "ACTIVE",
  isDefault: true,
  addressLine: null,
  city: null,
  region: null,
  postalCode: null,
  countryCode: null,
  contactName: null,
  contactPhone: null,
  contactEmail: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
}

function build(service: Record<string, unknown>) {
  const app = new Hono()
  app.route("/", createOperationalBranchRoutes({ service: service as never, requireAuth }))
  return app
}
const post = (app: Hono, path: string, body?: unknown) =>
  app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

describe("operational branch routes", () => {
  it("creates a branch (201) with an uppercased code and passes the actor", async () => {
    const create = vi.fn().mockResolvedValue(ok({ data: dto, msg: "created" }))
    const res = await post(build({ create }), `/organizations/${ORG}/operational-branches`, {
      code: "br-01",
      nameEn: "Downtown",
      nameAr: "وسط البلد",
    })
    expect(res.status).toBe(201)
    expect(create).toHaveBeenCalledWith(
      ACTOR,
      ORG,
      expect.objectContaining({ code: "BR-01", type: "store", isDefault: false })
    )
  })

  it("rejects an invalid body before reaching the service", async () => {
    const create = vi.fn()
    const res = await post(build({ create }), `/organizations/${ORG}/operational-branches`, {
      code: "lower case!",
      nameEn: "",
      nameAr: "",
    })
    expect(res.status).toBe(422)
    expect(create).not.toHaveBeenCalled()
  })

  it("maps a permission denial to 403, a taken code to 409 and a reserved code to 422", async () => {
    const denied = vi.fn().mockResolvedValue(fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "no" }))
    expect(
      (await post(build({ create: denied }), `/organizations/${ORG}/operational-branches`, {
        code: "A",
        nameEn: "A",
        nameAr: "أ",
      })).status
    ).toBe(403)
    const taken = vi
      .fn()
      .mockResolvedValue(fail({ error: OperationalBranchErrorCode.OPERATIONAL_BRANCH_CODE_TAKEN, msg: "taken" }))
    expect(
      (await post(build({ create: taken }), `/organizations/${ORG}/operational-branches`, {
        code: "A",
        nameEn: "A",
        nameAr: "أ",
      })).status
    ).toBe(409)
    const reserved = vi
      .fn()
      .mockResolvedValue(fail({ error: OperationalBranchErrorCode.OPERATIONAL_BRANCH_CODE_RESERVED, msg: "r" }))
    expect(
      (await post(build({ create: reserved }), `/organizations/${ORG}/operational-branches`, {
        code: "MAIN",
        nameEn: "A",
        nameAr: "أ",
      })).status
    ).toBe(422)
  })

  it("maps not found to 404", async () => {
    const get = vi.fn().mockResolvedValue(fail({ error: OperationalBranchErrorCode.OPERATIONAL_BRANCH_NOT_FOUND, msg: "nf" }))
    const res = await build({ get }).request(`/organizations/${ORG}/operational-branches/${BRANCH_ID}`)
    expect(res.status).toBe(404)
  })

  it("serves the list (data table) and the options (picker) endpoints", async () => {
    const list = vi.fn().mockResolvedValue(ok({ data: { items: [], page: 1, pageSize: 20, total: 0 }, msg: "ok" }))
    const listOptions = vi.fn().mockResolvedValue(ok({ data: { items: [], nextCursor: null }, msg: "ok" }))
    const app = build({ list, listOptions })
    expect((await app.request(`/organizations/${ORG}/operational-branches?status=ACTIVE&page=2`)).status).toBe(200)
    expect(list).toHaveBeenCalledWith(ACTOR, ORG, expect.objectContaining({ status: "ACTIVE", page: 2, pageSize: 20 }))
    expect((await app.request(`/organizations/${ORG}/operational-branch-options?limit=5`)).status).toBe(200)
    expect(listOptions).toHaveBeenCalledWith(ACTOR, ORG, expect.objectContaining({ limit: 5 }))
  })

  it("refuses to deactivate the default branch with 409", async () => {
    const deactivate = vi
      .fn()
      .mockResolvedValue(fail({ error: OperationalBranchErrorCode.OPERATIONAL_BRANCH_DEFAULT_PROTECTED, msg: "d" }))
    const res = await post(build({ deactivate }), `/organizations/${ORG}/operational-branches/${BRANCH_ID}/deactivate`)
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ success: false, code: "OPERATIONAL_BRANCH_DEFAULT_PROTECTED" })
  })

  it("serves the blockers read with the registered kinds", async () => {
    const blockers = vi.fn().mockResolvedValue(
      ok({
        data: {
          branchId: BRANCH_ID,
          canDeactivate: false,
          registeredKinds: ["default_branch"],
          blockers: [{ kind: "default_branch", message: "This is the default branch", count: null }],
        },
        msg: "ok",
      })
    )
    const res = await build({ blockers }).request(
      `/organizations/${ORG}/operational-branches/${BRANCH_ID}/blockers`
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({
      data: { registeredKinds: ["default_branch"], canDeactivate: false },
    })
  })

  it("deletes a branch (200) and returns the id", async () => {
    const del = vi.fn().mockResolvedValue(ok({ data: { id: BRANCH_ID }, msg: "ok" }))
    const res = await build({ delete: del }).request(`/organizations/${ORG}/operational-branches/${BRANCH_ID}`, {
      method: "DELETE",
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ data: { id: BRANCH_ID } })
  })

  it("maps an ineligible default to 422 on set-default", async () => {
    const setDefault = vi
      .fn()
      .mockResolvedValue(fail({ error: OperationalBranchErrorCode.OPERATIONAL_BRANCH_DEFAULT_NOT_ELIGIBLE, msg: "x" }))
    const res = await post(build({ setDefault }), `/organizations/${ORG}/operational-branches/${BRANCH_ID}/set-default`)
    expect(res.status).toBe(422)
  })
})
