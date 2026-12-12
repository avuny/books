import { describe, expect, it } from "vitest"
import { ACTOR, BRANCH_ID, ORG, branchRow, setup } from "./testing.js"
import { createOperationalBranchBlockerRegistry } from "./operational-branch.blockers.js"
import { createOperationalBranchUsageRegistry } from "./operational-branch.usage.js"

const createInput = {
  code: "BR-02",
  nameEn: "Maadi",
  nameAr: "المعادي",
  type: "store" as const,
  isDefault: false,
}

const usageSayingReferenced = createOperationalBranchUsageRegistry([
  { isReferenced: async () => true },
])

const blockersWithWarehouseCheck = createOperationalBranchBlockerRegistry([
  {
    kind: "default_branch",
    check: async (branch) => (branch.isDefault ? { kind: "default_branch", message: "default", count: null } : null),
  },
])

describe("authorization", () => {
  const calls: [string, (t: ReturnType<typeof setup>) => Promise<unknown>][] = [
    ["create", (t) => t.service.create(ACTOR, ORG, createInput)],
    ["list", (t) => t.service.list(ACTOR, ORG, { page: 1, pageSize: 20 })],
    ["listOptions", (t) => t.service.listOptions(ACTOR, ORG, { limit: 20 })],
    ["get", (t) => t.service.get(ACTOR, ORG, BRANCH_ID)],
    ["update", (t) => t.service.update(ACTOR, ORG, BRANCH_ID, { nameEn: "x" })],
    ["deactivate", (t) => t.service.deactivate(ACTOR, ORG, BRANCH_ID)],
    ["reactivate", (t) => t.service.reactivate(ACTOR, ORG, BRANCH_ID)],
    ["setDefault", (t) => t.service.setDefault(ACTOR, ORG, BRANCH_ID)],
    ["delete", (t) => t.service.delete(ACTOR, ORG, BRANCH_ID)],
    ["blockers", (t) => t.service.blockers(ACTOR, ORG, BRANCH_ID)],
  ]

  it.each(calls)("denies %s without permission and never touches the repository", async (_name, run) => {
    const t = setup()
    t.permissions.check.mockResolvedValue(false)
    const result = await run(t)
    expect(result).toMatchObject({ success: false, error: "ROLE_PERMISSION_DENIED" })
    expect(t.repository.transaction).not.toHaveBeenCalled()
    expect(t.repository.list).not.toHaveBeenCalled()
    expect(t.repository.find).not.toHaveBeenCalled()
    expect(t.repository.listOptions).not.toHaveBeenCalled()
    expect(t.activityLog.record).not.toHaveBeenCalled()
  })

  it("checks the organization-scoped permission string with the actor", async () => {
    const t = setup()
    t.repository.list.mockResolvedValue({ rows: [], total: 0 })
    await t.service.list(ACTOR, ORG, { page: 1, pageSize: 20 })
    expect(t.permissions.check).toHaveBeenCalledWith({ userId: ACTOR }, "read:operational-branch", {
      resourceId: ORG,
      orgId: ORG,
    })
  })

  it("authorizes reactivate and set-default with update:operational-branch", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow({ status: "INACTIVE" }))
    t.repository.update.mockResolvedValue({ ok: true, row: branchRow({ status: "ACTIVE" }) })
    await t.service.reactivate(ACTOR, ORG, BRANCH_ID)
    expect(t.permissions.check).toHaveBeenCalledWith(
      { userId: ACTOR },
      "update:operational-branch",
      expect.anything()
    )
  })
})

describe("create", () => {
  it("makes the first branch of an organization its default and logs after commit", async () => {
    const t = setup()
    t.repository.findDefault.mockResolvedValue(null)
    t.repository.insert.mockImplementation(async (_org, values) => ({ ok: true, row: branchRow(values) }))
    const result = await t.service.create(ACTOR, ORG, createInput)
    expect(t.repository.insert).toHaveBeenCalledWith(ORG, expect.objectContaining({ isDefault: true }), t.tx)
    expect(result).toMatchObject({ success: true, data: { isDefault: true, status: "ACTIVE" } })
    expect(t.activityLog.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "operational_branch.created", orgId: ORG, actorId: ACTOR })
    )
  })

  it("does not make a second branch the default", async () => {
    const t = setup()
    t.repository.findDefault.mockResolvedValue(branchRow({ code: "MAIN", isDefault: true }))
    t.repository.insert.mockImplementation(async (_org, values) => ({ ok: true, row: branchRow(values) }))
    await t.service.create(ACTOR, ORG, createInput)
    expect(t.repository.insert).toHaveBeenLastCalledWith(ORG, expect.objectContaining({ isDefault: false }), t.tx)
  })

  it("refuses a create that asks to take the default away from the current one", async () => {
    const t = setup()
    t.repository.findDefault.mockResolvedValue(branchRow({ code: "MAIN", isDefault: true }))
    const result = await t.service.create(ACTOR, ORG, { ...createInput, isDefault: true })
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_DEFAULT_TAKEN" })
    expect(t.repository.insert).not.toHaveBeenCalled()
  })

  it("rejects the reserved MAIN code before touching the database", async () => {
    const t = setup()
    const result = await t.service.create(ACTOR, ORG, { ...createInput, code: "MAIN" })
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_CODE_RESERVED" })
    expect(t.repository.transaction).not.toHaveBeenCalled()
  })

  it("reports a taken code and logs nothing", async () => {
    const t = setup()
    t.repository.findDefault.mockResolvedValue(null)
    t.repository.insert.mockResolvedValue({ ok: false, reason: "code_taken" })
    const result = await t.service.create(ACTOR, ORG, createInput)
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_CODE_TAKEN" })
    expect(t.activityLog.record).not.toHaveBeenCalled()
  })

  it("retries once as non-default when two first branches race for the default flag", async () => {
    const t = setup()
    t.repository.findDefault.mockResolvedValue(null)
    t.repository.insert
      .mockResolvedValueOnce({ ok: false, reason: "default_taken" })
      .mockImplementationOnce(async (_o, v) => ({ ok: true, row: branchRow(v) }))
    const result = await t.service.create(ACTOR, ORG, createInput)
    expect(result).toMatchObject({ success: true, data: { isDefault: false } })
    expect(t.repository.transaction).toHaveBeenCalledTimes(2)
  })
})

describe("update", () => {
  it("reports a missing branch", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(null)
    const result = await t.service.update(ACTOR, ORG, BRANCH_ID, { nameEn: "x" })
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_NOT_FOUND" })
  })

  it("refuses a reserved code before the transaction and refuses to rename MAIN", async () => {
    const t = setup()
    const reserved = await t.service.update(ACTOR, ORG, BRANCH_ID, { code: "MAIN" })
    expect(reserved).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_CODE_RESERVED" })
    expect(t.repository.transaction).not.toHaveBeenCalled()

    t.repository.find.mockResolvedValue(branchRow({ code: "MAIN", isDefault: true }))
    const renamed = await t.service.update(ACTOR, ORG, BRANCH_ID, { code: "HQ" })
    expect(renamed).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_CODE_RESERVED" })
  })

  it("locks the code once something references the branch", async () => {
    const t = setup({ usage: usageSayingReferenced })
    t.repository.find.mockResolvedValue(branchRow({ code: "BR-01" }))
    const result = await t.service.update(ACTOR, ORG, BRANCH_ID, { code: "BR-09" })
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_CODE_LOCKED" })
    expect(t.repository.update).not.toHaveBeenCalled()
  })

  it("updates the fields that were sent and logs which ones changed", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow())
    t.repository.update.mockImplementation(async (_o, _i, patch) => ({ ok: true, row: branchRow(patch) }))
    const result = await t.service.update(ACTOR, ORG, BRANCH_ID, { nameEn: "Zamalek", city: null })
    expect(result).toMatchObject({ success: true, data: { nameEn: "Zamalek", city: null } })
    expect(t.repository.update).toHaveBeenCalledWith(ORG, BRANCH_ID, { nameEn: "Zamalek", city: null }, t.tx)
    expect(t.activityLog.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "operational_branch.updated", metadata: { changedFields: ["nameEn", "city"] } })
    )
  })

  it("reports a taken code on update", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow())
    t.repository.update.mockResolvedValue({ ok: false, reason: "code_taken" })
    const result = await t.service.update(ACTOR, ORG, BRANCH_ID, { code: "BR-09" })
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_CODE_TAKEN" })
  })
})

describe("deactivate", () => {
  it("protects the default branch", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow({ isDefault: true }))
    const result = await t.service.deactivate(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_DEFAULT_PROTECTED" })
    expect(t.repository.update).not.toHaveBeenCalled()
  })

  it("refuses an already inactive branch", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow({ status: "INACTIVE" }))
    const result = await t.service.deactivate(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_ALREADY_INACTIVE" })
  })

  it("deactivates a non-default branch and logs it", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow())
    t.repository.update.mockResolvedValue({ ok: true, row: branchRow({ status: "INACTIVE" }) })
    const result = await t.service.deactivate(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({ success: true, data: { status: "INACTIVE" } })
    expect(t.repository.update).toHaveBeenCalledWith(ORG, BRANCH_ID, { status: "INACTIVE" }, t.tx)
    expect(t.activityLog.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "operational_branch.deactivated" })
    )
  })

  it("lets the registered checks decide, not a hard-coded rule", async () => {
    // B1 registers only the default-branch check, so a registry that always reports a blocker must
    // stop a branch that is not the default: the deactivation rule lives in the registry.
    const t = setup({
      blockers: createOperationalBranchBlockerRegistry([
        { kind: "default_branch", check: async () => ({ kind: "default_branch", message: "blocked", count: null }) },
      ]),
    })
    t.repository.find.mockResolvedValue(branchRow())
    const result = await t.service.deactivate(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_DEFAULT_PROTECTED" })
    expect(t.repository.update).not.toHaveBeenCalled()
  })
})

describe("reactivate", () => {
  it("refuses an already active branch", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow())
    const result = await t.service.reactivate(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_ALREADY_ACTIVE" })
  })

  it("reactivates an inactive branch and logs it", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow({ status: "INACTIVE" }))
    t.repository.update.mockResolvedValue({ ok: true, row: branchRow({ status: "ACTIVE" }) })
    const result = await t.service.reactivate(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({ success: true, data: { status: "ACTIVE" } })
    expect(t.activityLog.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "operational_branch.reactivated" })
    )
  })
})

describe("setDefault", () => {
  it("refuses an inactive branch", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow({ status: "INACTIVE" }))
    const result = await t.service.setDefault(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_DEFAULT_NOT_ELIGIBLE" })
  })

  it("changes nothing and logs nothing when the branch already is the default", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow({ isDefault: true }))
    const result = await t.service.setDefault(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({ success: true, data: { isDefault: true } })
    expect(t.repository.clearDefault).not.toHaveBeenCalled()
    expect(t.activityLog.record).not.toHaveBeenCalled()
  })

  it("clears the old default, sets the new one and logs the previous id", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow())
    t.repository.findDefault.mockResolvedValue(branchRow({ id: "prev", code: "MAIN", isDefault: true }))
    t.repository.update.mockResolvedValue({ ok: true, row: branchRow({ isDefault: true }) })
    const result = await t.service.setDefault(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({ success: true, data: { isDefault: true } })
    expect(t.repository.clearDefault).toHaveBeenCalledWith(ORG, t.tx)
    expect(t.activityLog.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "operational_branch.default_changed",
        metadata: { previousDefaultId: "prev" },
      })
    )
  })
})

describe("delete", () => {
  it("protects the default branch", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow({ isDefault: true }))
    const result = await t.service.delete(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_DEFAULT_PROTECTED" })
  })

  it("refuses to delete the branch the system creates", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow({ code: "MAIN" }))
    const result = await t.service.delete(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_CODE_RESERVED" })
  })

  it("refuses a branch other records use, and keeps it for deactivation", async () => {
    const t = setup({ usage: usageSayingReferenced })
    t.repository.find.mockResolvedValue(branchRow())
    const result = await t.service.delete(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_IN_USE" })
    expect(t.repository.delete).not.toHaveBeenCalled()
  })

  it("deletes a never-used branch and logs it", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow())
    t.repository.delete.mockResolvedValue({ ok: true })
    const result = await t.service.delete(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({ success: true, data: { id: BRANCH_ID } })
    expect(t.activityLog.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "operational_branch.deleted", metadata: { code: "BR-01" } })
    )
  })
})

describe("blockers", () => {
  it("names the registered checks and says the default branch cannot be deactivated", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow({ isDefault: true }))
    const result = await t.service.blockers(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({
      success: true,
      data: {
        canDeactivate: false,
        registeredKinds: ["default_branch"],
        blockers: [{ kind: "default_branch" }],
      },
    })
  })

  it("reports an active non-default branch as deactivatable", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(branchRow())
    const result = await t.service.blockers(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({
      success: true,
      data: { canDeactivate: true, blockers: [] },
    })
  })

  it("reports a missing branch", async () => {
    const t = setup()
    t.repository.find.mockResolvedValue(null)
    const result = await t.service.blockers(ACTOR, ORG, BRANCH_ID)
    expect(result).toMatchObject({ success: false, error: "OPERATIONAL_BRANCH_NOT_FOUND" })
  })
})
