import { beforeEach, describe, expect, it } from "vitest"
import {
  AssemblyCostTypeErrorCode as Err,
  DEFAULT_ASSEMBLY_COST_TYPES,
  RoleErrorCode,
} from "@avuny/contracts"
import type { AssemblyCostType, NewAssemblyCostType } from "@avuny/db"
import { createAssemblyCostTypeService } from "./assembly-cost-type.service.js"
import type { AssemblyCostTypeRepository } from "./assembly-cost-type.types.js"

class InMemoryAssemblyCostTypeRepository implements AssemblyCostTypeRepository {
  rows: AssemblyCostType[] = []
  accounts: Record<string, { id: string; code: string; name: string; type: string; isActive: boolean; allowPosting: boolean }> = {}
  private seq = 0
  /** Mirrors the repository's left join: account code and name, or nulls when unset. */
  private joined(r: AssemblyCostType) {
    const a = r.expenseAccountId ? this.accounts[r.expenseAccountId] : undefined
    return { ...r, expenseAccountCode: a?.code ?? null, expenseAccountName: a?.name ?? null }
  }
  async list(_o: string, { includeInactive, kind, search }: { includeInactive: boolean; kind?: string; search?: string }) {
    return this.rows
      .filter((r) => (includeInactive || r.isActive) && (!kind || r.kind === kind) && (!search || r.name.toLowerCase().includes(search.toLowerCase())))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((r) => this.joined(r))
  }
  async findById(_o: string, id: string) {
    const row = this.rows.find((r) => r.id === id)
    return row ? this.joined(row) : null
  }
  async findExpenseAccount(_o: string, accountId: string) {
    const a = this.accounts[accountId]
    return a ? { id: a.id, type: a.type, isActive: a.isActive, allowPosting: a.allowPosting } : null
  }
  async findByName(_o: string, name: string, exceptId?: string) {
    return this.rows.find((r) => r.id !== exceptId && r.name.toLowerCase() === name.toLowerCase()) ?? null
  }
  async countDefaults() {
    return this.rows.filter((r) => r.code !== null).length
  }
  async insertDefaults(orgId: string, rows: readonly Omit<NewAssemblyCostType, "orgId" | "id">[]) {
    for (const r of rows) {
      const clash = this.rows.some((x) => (r.code !== null && x.code === r.code) || x.name.toLowerCase() === r.name.toLowerCase())
      if (!clash) await this.insert(orgId, r)
    }
  }
  async insert(orgId: string, values: Omit<NewAssemblyCostType, "orgId" | "id">) {
    if (this.rows.some((r) => r.name.toLowerCase() === values.name.toLowerCase())) {
      return { ok: false as const, reason: "name_taken" as const }
    }
    const now = new Date()
    const row = {
      code: null, unitLabel: null, defaultRateMinor: null, notes: null, isActive: true, createdBy: null,
      createdAt: now, updatedAt: now,
      ...values, id: `00000000-0000-4000-a000-${String(++this.seq).padStart(12, "0")}`, orgId,
    } as AssemblyCostType
    this.rows.push(row)
    return { ok: true as const, row: this.joined(row) }
  }
  async update(_o: string, id: string, patch: Partial<AssemblyCostType>) {
    const row = this.rows.find((r) => r.id === id)
    if (!row) return null
    for (const [k, v] of Object.entries(patch)) if (v !== undefined) (row as any)[k] = v
    return this.joined(row)
  }
  async deleteById(_o: string, id: string) {
    this.rows = this.rows.filter((r) => r.id !== id)
  }
}

const orgId = "11111111-1111-4111-a111-111111111111"
const actorId = "22222222-2222-4222-a222-222222222222"

describe("AssemblyCostTypeService", () => {
  let repo: InMemoryAssemblyCostTypeRepository
  let allow = true
  const service = () =>
    createAssemblyCostTypeService({
      repository: repo,
      permissions: { check: async () => allow },
      activityLog: { record: async () => undefined },
    })

  beforeEach(() => {
    repo = new InMemoryAssemblyCostTypeRepository()
    allow = true
  })

  it("seeds the default cost types lazily and idempotently on list", async () => {
    await service().list(actorId, orgId, {})
    await service().list(actorId, orgId, {})
    const res = await service().list(actorId, orgId, {})
    expect(res.success && res.data.items.length).toBe(DEFAULT_ASSEMBLY_COST_TYPES.length)
    expect(res.success && res.data.items.every((i) => i.isDefault)).toBe(true)
  })

  it("does not resurrect a deleted-looking default when a custom row took its name", async () => {
    await service().create(actorId, orgId, { name: "Labor", kind: "LABOR" })
    const res = await service().list(actorId, orgId, {})
    expect(res.success && res.data.items.filter((i) => i.name === "Labor").length).toBe(1)
  })

  it("creates a custom cost type and maps the rate to a string", async () => {
    const res = await service().create(actorId, orgId, {
      name: "Machine time CNC",
      kind: "MACHINE",
      defaultRateMinor: "12500",
      unitLabel: "hour",
    })
    expect(res.success && res.data).toMatchObject({
      name: "Machine time CNC",
      kind: "MACHINE",
      defaultRateMinor: "12500",
      unitLabel: "hour",
      isDefault: false,
      isActive: true,
    })
  })

  it("rejects a duplicate name case-insensitively", async () => {
    await service().create(actorId, orgId, { name: "Packing", kind: "SERVICE" })
    const res = await service().create(actorId, orgId, { name: "packing", kind: "OTHER" })
    expect(!res.success && res.error).toBe(Err.ASSEMBLY_COST_TYPE_NAME_TAKEN)
  })

  it("renames, deactivates and reactivates through update", async () => {
    const created = await service().create(actorId, orgId, { name: "Packing", kind: "SERVICE" })
    const id = created.success ? created.data.id : ""
    const renamed = await service().update(actorId, orgId, id, { name: "Packing service" })
    expect(renamed.success && renamed.data.name).toBe("Packing service")
    const off = await service().update(actorId, orgId, id, { isActive: false })
    expect(off.success && off.data.isActive).toBe(false)
    const activeOnly = await service().list(actorId, orgId, {})
    expect(activeOnly.success && activeOnly.data.items.some((i) => i.id === id)).toBe(false)
    const all = await service().list(actorId, orgId, { includeInactive: true })
    expect(all.success && all.data.items.some((i) => i.id === id)).toBe(true)
  })

  it("allows clearing the default rate with null", async () => {
    const created = await service().create(actorId, orgId, { name: "Packing", kind: "SERVICE", defaultRateMinor: "100" })
    const id = created.success ? created.data.id : ""
    const res = await service().update(actorId, orgId, id, { defaultRateMinor: null })
    expect(res.success && res.data.defaultRateMinor).toBe(null)
  })

  it("refuses to delete a seeded default but deletes a custom row", async () => {
    const list = await service().list(actorId, orgId, {})
    const seeded = list.success ? list.data.items[0]! : undefined
    const blocked = await service().delete(actorId, orgId, seeded!.id)
    expect(!blocked.success && blocked.error).toBe(Err.ASSEMBLY_COST_TYPE_DEFAULT_PROTECTED)

    const created = await service().create(actorId, orgId, { name: "Custom", kind: "OTHER" })
    const id = created.success ? created.data.id : ""
    const deleted = await service().delete(actorId, orgId, id)
    expect(deleted.success).toBe(true)
    expect(repo.rows.some((r) => r.id === id)).toBe(false)
  })

  it("accepts an active expense account and returns its code and name", async () => {
    const accountId = "33333333-3333-4333-a333-333333333333"
    repo.accounts[accountId] = { id: accountId, code: "5600", name: "Assembly labor", type: "EXPENSE", isActive: true, allowPosting: true }
    const res = await service().create(actorId, orgId, { name: "Assembly labor custom", kind: "LABOR", expenseAccountId: accountId })
    expect(res.success && res.data).toMatchObject({
      expenseAccountId: accountId,
      expenseAccountCode: "5600",
      expenseAccountName: "Assembly labor",
    })
  })

  it("rejects a missing, inactive, non-postable or non-expense account", async () => {
    const inactive = "33333333-3333-4333-a333-333333333301"
    const group = "33333333-3333-4333-a333-333333333302"
    const asset = "33333333-3333-4333-a333-333333333303"
    repo.accounts[inactive] = { id: inactive, code: "5601", name: "Inactive expense", type: "EXPENSE", isActive: false, allowPosting: true }
    repo.accounts[group] = { id: group, code: "5602", name: "Expense group", type: "EXPENSE", isActive: true, allowPosting: false }
    repo.accounts[asset] = { id: asset, code: "1000", name: "Cash", type: "ASSET", isActive: true, allowPosting: true }
    for (const accountId of [inactive, group, asset, "99999999-9999-4999-a999-999999999901"]) {
      const res = await service().create(actorId, orgId, { name: `Cost ${accountId.slice(-4)}`, kind: "OTHER", expenseAccountId: accountId })
      expect(!res.success && res.error).toBe(Err.ASSEMBLY_COST_TYPE_EXPENSE_ACCOUNT_INVALID)
    }
  })

  it("sets, keeps and clears the expense account through update", async () => {
    const accountId = "33333333-3333-4333-a333-333333333310"
    repo.accounts[accountId] = { id: accountId, code: "5600", name: "Assembly labor", type: "EXPENSE", isActive: true, allowPosting: true }
    const created = await service().create(actorId, orgId, { name: "Labor custom", kind: "LABOR" })
    const id = created.success ? created.data.id : ""
    const set = await service().update(actorId, orgId, id, { expenseAccountId: accountId })
    expect(set.success && set.data.expenseAccountCode).toBe("5600")
    const kept = await service().update(actorId, orgId, id, { name: "Labor custom 2" })
    expect(kept.success && kept.data.expenseAccountId).toBe(accountId)
    const bad = await service().update(actorId, orgId, id, { expenseAccountId: "99999999-9999-4999-a999-999999999902" })
    expect(!bad.success && bad.error).toBe(Err.ASSEMBLY_COST_TYPE_EXPENSE_ACCOUNT_INVALID)
    const cleared = await service().update(actorId, orgId, id, { expenseAccountId: null })
    expect(cleared.success && cleared.data.expenseAccountId).toBe(null)
  })

  it("returns NOT_FOUND for unknown ids", async () => {
    const missing = "99999999-9999-4999-a999-999999999999"
    const got = await service().get(actorId, orgId, missing)
    expect(!got.success && got.error).toBe(Err.ASSEMBLY_COST_TYPE_NOT_FOUND)
    const updated = await service().update(actorId, orgId, missing, { name: "x" })
    expect(!updated.success && updated.error).toBe(Err.ASSEMBLY_COST_TYPE_NOT_FOUND)
    const deleted = await service().delete(actorId, orgId, missing)
    expect(!deleted.success && deleted.error).toBe(Err.ASSEMBLY_COST_TYPE_NOT_FOUND)
  })

  it("denies every action without permission", async () => {
    allow = false
    for (const res of [
      await service().list(actorId, orgId, {}),
      await service().get(actorId, orgId, "x"),
      await service().create(actorId, orgId, { name: "x", kind: "OTHER" }),
      await service().update(actorId, orgId, "x", { name: "y" }),
      await service().delete(actorId, orgId, "x"),
    ]) {
      expect(!res.success && res.error).toBe(RoleErrorCode.ROLE_PERMISSION_DENIED)
    }
  })
})
