import { beforeEach, describe, expect, it } from "vitest"
import { RoleErrorCode, TaxErrorCode as Err } from "@avuny/contracts"
import type { Tx } from "@avuny/db"
import { createTaxService } from "./tax.service.js"
import type { TaxAction, TaxRepository } from "./tax.types.js"
import { pickEffectiveRate, planRateInsert, type RateWindow } from "./tax.rates.js"
import { resolveRule } from "@avuny/contracts/tax"

/** TEST rates only, not statutory figures. */
const TEST_RATE_10 = 1000
const TEST_RATE_12 = 1200

type Row = Record<string, any>

/** In-memory repository with just the methods the service uses. Every row carries its org id. */
class Fake {
  codes: Row[] = []
  rates: Row[] = []
  groups: Row[] = []
  members: Row[] = []
  lines: Row[] = []
  classes: Row[] = []
  rules: Row[] = []
  policy: Row | null = null
  seq = 0
  id = () => `00000000-0000-4000-a000-${String(++this.seq).padStart(12, "0")}`
  async listCodes(o: string) {
    return this.codes.filter((c) => c.orgId === o)
  }
  async listClasses(o: string) {
    return this.classes.filter((c) => c.orgId === o)
  }
  async insertClass(o: string, v: Row) {
    if (this.classes.some((c) => c.orgId === o && c.kind === v.kind && c.code.toLowerCase() === v.code.toLowerCase())) return { ok: false as const, reason: "code_taken" as const }
    const row = { id: this.id(), orgId: o, isActive: true, ...v }
    this.classes.push(row)
    return { ok: true as const, row }
  }
  async listRules(o: string) {
    return this.rules.filter((r) => r.orgId === o)
  }
  async listActiveRules(o: string, date: string) {
    return this.rules.filter(
      (r) => r.orgId === o && r.isActive !== false && r.effectiveFrom <= date && (r.effectiveTo == null || date < r.effectiveTo)
    )
  }
  async listAllRates(o: string) {
    return this.rates.filter((r) => r.orgId === o)
  }
  /** Class ids carried by an item or a category, as { orgId, id } rows so the org filter is real. */
  itemClassIds: Row[] = []
  partyClassIds: Row[] = []
  async listItemClassIdsInUse(o: string) {
    return this.itemClassIds.filter((c) => c.orgId === o).map((c) => c.id as string)
  }
  async listPartyClassIdsInUse(o: string) {
    return this.partyClassIds.filter((c) => c.orgId === o).map((c) => c.id as string)
  }
  async insertRule(o: string, v: Row) {
    if (this.rules.some((r) => r.orgId === o && r.priority === v.priority)) return { ok: false as const, reason: "priority_taken" as const }
    const row = { id: this.id(), orgId: o, isActive: true, ...v }
    this.rules.push(row)
    return { ok: true as const, row }
  }
  async updateRule(o: string, id: string, patch: Row) {
    const r = this.rules.find((x) => x.orgId === o && x.id === id)
    if (!r) return { ok: false as const, reason: "not_found" as const }
    if (patch.priority !== undefined && this.rules.some((x) => x.orgId === o && x.id !== id && x.priority === patch.priority)) {
      return { ok: false as const, reason: "priority_taken" as const }
    }
    Object.assign(r, patch)
    return { ok: true as const, row: r }
  }
  async findCodeById(o: string, id: string) {
    return this.codes.find((c) => c.orgId === o && c.id === id) ?? null
  }
  async findCodesByIds(o: string, ids: readonly string[]) {
    return this.codes.filter((c) => c.orgId === o && ids.includes(c.id))
  }
  async lockCode(o: string, id: string) {
    return this.findCodeById(o, id)
  }
  async insertCode(o: string, v: Row) {
    if (this.codes.some((c) => c.orgId === o && c.code.toLowerCase() === v.code.toLowerCase())) return { ok: false as const, reason: "code_taken" as const }
    const row = { id: this.id(), orgId: o, signedOffBy: null, signedOffAt: null, ...v }
    this.codes.push(row)
    return { ok: true as const, row }
  }
  async updateCode(o: string, id: string, patch: Row) {
    const c = await this.findCodeById(o, id)
    if (!c) return null
    Object.assign(c, patch)
    return c
  }
  async listRates(o: string, codeId: string) {
    return this.rates.filter((r) => r.orgId === o && r.taxCodeId === codeId).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
  }
  async findEffectiveRate(o: string, codeId: string, date: string) {
    return pickEffectiveRate((await this.listRates(o, codeId)) as RateWindow[], date) as Row | null
  }
  async insertRate(o: string, v: Row) {
    const row = { id: this.id(), orgId: o, ...v }
    this.rates.push(row)
    return row
  }
  async closeRate(o: string, id: string, to: string) {
    const r = this.rates.find((x) => x.orgId === o && x.id === id)
    if (r) r.effectiveTo = to
  }
  async deleteRate(o: string, codeId: string, id: string) {
    const i = this.rates.findIndex((x) => x.orgId === o && x.taxCodeId === codeId && x.id === id)
    if (i < 0) return false
    this.rates.splice(i, 1)
    return true
  }
  async findGroup(o: string, id: string) {
    const group = this.groups.find((g) => g.orgId === o && g.id === id)
    return group ? { group, members: this.members.filter((m) => m.groupId === id).sort((a, b) => a.position - b.position) } : null
  }
  async insertGroup(o: string, g: Row, members: Row[]) {
    const group = { id: this.id(), orgId: o, ...g }
    this.groups.push(group)
    const rows = members.map((m) => ({ id: this.id(), orgId: o, groupId: group.id, ...m }))
    this.members.push(...rows)
    return { ok: true as const, group, members: rows }
  }
  async findPolicy(o: string) {
    return this.policy && this.policy.orgId === o ? this.policy : null
  }
  async insertTaxLines(o: string, rows: Row[]) {
    for (const r of rows) {
      if (this.lines.some((x) => x.orgId === o && x.documentId === r.documentId && x.lineId === r.lineId && x.position === r.position)) return { ok: false as const, reason: "snapshot_exists" as const }
    }
    this.lines.push(...rows.map((r) => ({ ...r, orgId: o })))
    return { ok: true as const }
  }
  async listTaxLines(o: string, documentType: string, documentId: string) {
    return this.lines.filter((x) => x.orgId === o && x.documentType === documentType && x.documentId === documentId)
  }
}

const ORG = "00000000-0000-4000-b000-000000000001"
const OTHER_ORG = "00000000-0000-4000-b000-000000000002"
const PERSON = "00000000-0000-4000-c000-000000000001"
const BOT = "00000000-0000-4000-c000-000000000002"
const tx = {} as Tx

describe("tax service", () => {
  let fake: Fake
  let audits: string[]
  let allowed: Record<string, TaxAction[]>
  let svc: ReturnType<typeof createTaxService>

  const ALL_WRITES: TaxAction[] = [
    "create:tax-code",
    "update:tax-code",
    "delete:tax-code",
    "create:tax-rate",
    "delete:tax-rate",
    "create:tax-group",
    "update:tax-group",
    "delete:tax-group",
    "create:tax-class",
    "update:tax-class",
    "delete:tax-class",
    "create:tax-rule",
    "update:tax-rule",
    "delete:tax-rule",
    "update:tax-party-profile",
    "delete:tax-party-profile",
    "update:tax-policy",
  ]

  beforeEach(() => {
    fake = new Fake()
    audits = []
    allowed = { [PERSON]: [...ALL_WRITES, "signoff:tax-code"], [BOT]: [...ALL_WRITES] }
    svc = createTaxService({
      repository: fake as unknown as TaxRepository,
      transaction: (fn) => fn(tx),
      authorize: async (actor, _org, action) => allowed[actor]?.includes(action) ?? false,
      activityLog: { record: async (e) => void audits.push(e.action) },
    })
  })

  const mkCode = async (over: Partial<Parameters<typeof svc.createCode>[2]> = {}) => {
    const r = await svc.createCode(PERSON, ORG, { code: "VAT_TEST", nameEn: "Test VAT", nameAr: "ضريبة اختبار", kind: "VAT", direction: "SALES", behavior: "ADDED", ...over })
    if (!r.success) throw new Error(r.error)
    return r.data
  }
  const activate = async (id: string) => {
    expect((await svc.signOffCode(PERSON, ORG, id)).success).toBe(true)
    const a = await svc.activateCode(PERSON, ORG, id)
    expect(a.success).toBe(true)
  }
  const code = (r: { success: boolean; error?: string }) => (r.success ? null : r.error)

  it("creates a DRAFT code, refuses a duplicate code per organization, allows it in another", async () => {
    const c = await mkCode()
    expect(c.status).toBe("DRAFT")
    expect(code(await svc.createCode(PERSON, ORG, { code: "vat_test", nameEn: "x", nameAr: "x", kind: "VAT", direction: "SALES", behavior: "ADDED" }))).toBe(Err.TAX_CODE_TAKEN)
    expect((await svc.createCode(PERSON, OTHER_ORG, { code: "VAT_TEST", nameEn: "x", nameAr: "x", kind: "VAT", direction: "SALES", behavior: "ADDED" })).success).toBe(true)
  })

  it("keeps a withholding base only on WITHHELD codes", async () => {
    expect((await mkCode({ code: "A", behavior: "ADDED", withholdingBase: "GROSS" })).withholdingBase).toBeNull()
    expect((await mkCode({ code: "W", kind: "WITHHOLDING", behavior: "WITHHELD", withholdingBase: "GROSS" })).withholdingBase).toBe("GROSS")
  })

  it("needs permission for each write and a separate permission for sign-off (T13)", async () => {
    allowed[BOT] = []
    expect(code(await svc.createCode(BOT, ORG, { code: "X", nameEn: "x", nameAr: "x", kind: "OTHER", direction: "SALES", behavior: "ADDED" }))).toBe(RoleErrorCode.ROLE_PERMISSION_DENIED)
    allowed[BOT] = [...ALL_WRITES]
    const c = await mkCode()
    expect(code(await svc.signOffCode(BOT, ORG, c.id))).toBe(RoleErrorCode.ROLE_PERMISSION_DENIED)
    expect(fake.codes[0]?.signedOffBy).toBeNull()
  })

  it("refuses to activate a statutory code without sign-off, allows it after", async () => {
    const c = await mkCode()
    expect(code(await svc.activateCode(PERSON, ORG, c.id))).toBe(Err.TAX_SIGNOFF_REQUIRED)
    await activate(c.id)
    expect(fake.codes[0]?.status).toBe("ACTIVE")
    expect(fake.codes[0]?.signedOffBy).toBe(PERSON)
  })

  it("adding a rate to a signed-off statutory code clears the sign-off and returns it to DRAFT", async () => {
    const c = await mkCode()
    await activate(c.id)
    const r = await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: TEST_RATE_10, effectiveFrom: "2026-01-01" })
    expect(r.success).toBe(true)
    const after = fake.codes.find((x) => x.id === c.id)!
    expect(after.signedOffBy).toBeNull()
    expect(after.signedOffAt).toBeNull()
    expect(after.status).toBe("DRAFT")
    expect(audits).toContain("tax_code.signoff_cleared")
    // Re-activation needs a fresh sign-off of the new rate set.
    expect(code(await svc.activateCode(PERSON, ORG, c.id))).toBe(Err.TAX_SIGNOFF_REQUIRED)
  })

  it("deletes a mistaken rate while the code is DRAFT, then the same date can be re-entered (#2254)", async () => {
    const c = await mkCode()
    const wrong = await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: 14, effectiveFrom: "2026-01-01" })
    if (!wrong.success) throw new Error(wrong.error)
    // The trap #2254 reports: a second rate on the same date overlaps, and the
    // code itself cannot be deleted while it carries the mistaken rate.
    expect(code(await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: 1400, effectiveFrom: "2026-01-01" }))).toBe(Err.TAX_RATE_OVERLAP)
    expect(code(await svc.deleteCode(PERSON, ORG, c.id))).toBe(Err.TAX_CODE_NOT_DRAFT)
    expect((await svc.deleteRate(PERSON, ORG, c.id, wrong.data.id)).success).toBe(true)
    expect(audits).toContain("tax_rate.deleted")
    expect((await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: 1400, effectiveFrom: "2026-01-01" })).success).toBe(true)
  })

  it("refuses to delete a rate once the code leaves DRAFT, and names a missing rate (#2254)", async () => {
    const c = await mkCode()
    const r = await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: TEST_RATE_10, effectiveFrom: "2026-01-01" })
    if (!r.success) throw new Error(r.error)
    expect(code(await svc.deleteRate(PERSON, ORG, c.id, "00000000-0000-4000-a000-000000009999"))).toBe(Err.TAX_RATE_NOT_FOUND)
    await activate(c.id)
    expect(code(await svc.deleteRate(PERSON, ORG, c.id, r.data.id))).toBe(Err.TAX_CODE_NOT_DRAFT)
    expect(fake.rates).toHaveLength(1)
  })

  it("deleting a rate from a signed-off draft clears the sign-off (#2254)", async () => {
    const c = await mkCode()
    const r = await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: TEST_RATE_10, effectiveFrom: "2026-01-01" })
    if (!r.success) throw new Error(r.error)
    expect((await svc.signOffCode(PERSON, ORG, c.id)).success).toBe(true)
    expect((await svc.deleteRate(PERSON, ORG, c.id, r.data.id)).success).toBe(true)
    const after = fake.codes.find((x) => x.id === c.id)!
    expect(after.signedOffBy).toBeNull()
    expect(after.status).toBe("DRAFT")
  })

  it("adding a rate to a signed-off non-statutory code clears the sign-off but keeps it ACTIVE", async () => {
    const c = await mkCode({ code: "OTHER_TEST", kind: "OTHER" })
    expect((await svc.signOffCode(PERSON, ORG, c.id)).success).toBe(true)
    expect((await svc.activateCode(PERSON, ORG, c.id)).success).toBe(true)
    expect((await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: TEST_RATE_10, effectiveFrom: "2026-01-01" })).success).toBe(true)
    const after = fake.codes.find((x) => x.id === c.id)!
    expect(after.signedOffBy).toBeNull()
    expect(after.status).toBe("ACTIVE")
  })

  it("changing recoverable or the source ref on a signed-off code clears the sign-off", async () => {
    const c = await mkCode()
    await activate(c.id)
    expect((await svc.updateCode(PERSON, ORG, c.id, { recoverable: false })).success).toBe(true)
    let after = fake.codes.find((x) => x.id === c.id)!
    expect(after.signedOffBy).toBeNull()
    expect(after.status).toBe("DRAFT")

    await activate(c.id)
    expect((await svc.updateCode(PERSON, ORG, c.id, { sourceRef: "TEST-REF-2" })).success).toBe(true)
    after = fake.codes.find((x) => x.id === c.id)!
    expect(after.signedOffBy).toBeNull()
    expect(after.status).toBe("DRAFT")
  })

  it("renaming a signed-off code keeps the sign-off", async () => {
    const c = await mkCode()
    await activate(c.id)
    expect((await svc.updateCode(PERSON, ORG, c.id, { nameEn: "Renamed TEST VAT" })).success).toBe(true)
    const after = fake.codes.find((x) => x.id === c.id)!
    expect(after.signedOffBy).toBe(PERSON)
    expect(after.status).toBe("ACTIVE")
  })

  it("dual-writes the Arabic name into nameTranslations on create (#2075)", async () => {
    const c = await mkCode()
    expect(fake.codes.find((x) => x.id === c.id)?.nameTranslations).toEqual({ ar: "ضريبة اختبار" })

    const cls = await svc.createClass(PERSON, ORG, {
      kind: "ITEM",
      code: "STANDARD_TEST",
      nameEn: "Standard test",
      nameAr: "قياسي اختبار",
    })
    expect(cls.success).toBe(true)
    expect(fake.classes[0]?.nameTranslations).toEqual({ ar: "قياسي اختبار" })

    const grp = await svc.createGroup(PERSON, ORG, {
      code: "GROUP_TEST",
      nameEn: "Group test",
      nameAr: "مجموعة اختبار",
      members: [{ taxCodeId: c.id }],
    })
    expect(grp.success).toBe(true)
    expect(fake.groups[0]?.nameTranslations).toEqual({ ar: "مجموعة اختبار" })
  })

  it("refuses a nameAr that disagrees with nameTranslations.ar (#2075)", async () => {
    const r = await svc.createCode(PERSON, ORG, {
      code: "DISAGREE_TEST",
      nameEn: "Disagree test",
      nameAr: "أول",
      nameTranslations: { ar: "ثان" },
      kind: "OTHER",
      direction: "SALES",
      behavior: "ADDED",
    })
    expect(r.success).toBe(false)
    expect(fake.codes).toHaveLength(0)
  })

  it("refuses a base name that disagrees with nameTranslations.en (#2075)", async () => {
    const r = await svc.createClass(PERSON, ORG, {
      kind: "ITEM",
      code: "BASE_TEST",
      nameEn: "Base test",
      nameAr: "أساس",
      nameTranslations: { en: "Other base" },
    })
    expect(r.success).toBe(false)
    expect(fake.classes).toHaveLength(0)
  })

  it("refuses a locale that is not enabled (#2075)", async () => {
    const r = await svc.createCode(PERSON, ORG, {
      code: "LOCALE_TEST",
      nameEn: "Locale test",
      nameAr: "محلي",
      nameTranslations: { fr: "Local" },
      kind: "OTHER",
      direction: "SALES",
      behavior: "ADDED",
    })
    expect(r.success).toBe(false)
    expect(fake.codes).toHaveLength(0)
  })

  it("updateCode carries a supplied map and mirrors ar into nameAr (#2075)", async () => {
    const c = await mkCode()
    const r = await svc.updateCode(PERSON, ORG, c.id, { nameTranslations: { ar: "ضريبة محدثة" } })
    expect(r.success).toBe(true)
    const after = fake.codes.find((x) => x.id === c.id)!
    expect(after.nameAr).toBe("ضريبة محدثة")
    expect(after.nameTranslations).toEqual({ ar: "ضريبة محدثة" })
  })

  it("a bot with write permission cannot activate a statutory code (D-TAX-3)", async () => {
    const c = await mkCode()
    expect(code(await svc.activateCode(BOT, ORG, c.id))).toBe(Err.TAX_SIGNOFF_REQUIRED)
  })

  it("does not return or change a code of another organization", async () => {
    const c = await mkCode()
    expect(code(await svc.activateCode(PERSON, OTHER_ORG, c.id))).toBe(Err.TAX_CODE_NOT_FOUND)
    expect(code(await svc.getEffectiveRate(OTHER_ORG, c.id, "2026-01-01"))).toBe(Err.TAX_RATE_NOT_EFFECTIVE)
  })

  it("a new open ended rate closes the previous one, overlap is refused", async () => {
    const c = await mkCode()
    expect((await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: TEST_RATE_10, effectiveFrom: "2026-01-01" })).success).toBe(true)
    expect((await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: TEST_RATE_12, effectiveFrom: "2026-07-01" })).success).toBe(true)
    expect(fake.rates.map((r) => [r.effectiveFrom, r.effectiveTo])).toEqual([
      ["2026-01-01", "2026-07-01"],
      ["2026-07-01", null],
    ])
    expect(code(await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: 500, effectiveFrom: "2026-03-01" }))).toBe(Err.TAX_RATE_OVERLAP)
    expect(fake.rates).toHaveLength(2)
  })

  const mkRule = async (over: Record<string, unknown> = {}) => {
    const c = await mkCode()
    const r = await svc.createRule(PERSON, ORG, { priority: 10, effectiveFrom: "2026-01-01", resultTaxCodeId: c.id, ...over })
    if (!r.success) throw new Error(r.error)
    return r.data
  }

  it("refuses a region on a new rule, because no jurisdiction source can match it (#1904)", async () => {
    const c = await mkCode()
    const refused = await svc.createRule(PERSON, ORG, { priority: 10, effectiveFrom: "2026-01-01", resultTaxCodeId: c.id, region: "EG" })
    expect(code(refused)).toBe(Err.TAX_REGION_NOT_USABLE)
    expect(fake.rules).toHaveLength(0)
    // A blank region is not a region: an empty form field must still save, and it is stored as absent.
    const blank = await svc.createRule(PERSON, ORG, { priority: 10, effectiveFrom: "2026-01-01", resultTaxCodeId: c.id, region: "   " })
    expect(blank.success).toBe(true)
    expect(fake.rules[0]?.region).toBeNull()
  })

  it("a region already on a rule can be cleared but not set or changed (#1904)", async () => {
    const rule = await mkRule()
    fake.rules[0]!.region = "EG" // a rule configured before this guard existed
    expect(code(await svc.updateRule(PERSON, ORG, rule.id, { region: "Cairo" }))).toBe(Err.TAX_REGION_NOT_USABLE)
    // Echoing the stored value is not a change, so an edit of another field on such a rule still saves.
    expect((await svc.updateRule(PERSON, ORG, rule.id, { priority: 20, region: "EG" })).success).toBe(true)
    expect((await svc.updateRule(PERSON, ORG, rule.id, { region: null })).success).toBe(true)
    expect(fake.rules[0]?.region).toBeNull()
  })

  describe("calculate", () => {
    const setup = async () => {
      const c = await mkCode()
      await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: TEST_RATE_10, effectiveFrom: "2026-01-01" })
      await activate(c.id)
      return c
    }
    const req = (id: string, over: Record<string, unknown> = {}) => ({ taxDate: "2026-03-01", direction: "SALES" as const, lines: [{ lineId: "l1", amountMinor: 10000n, taxCodeId: id }], ...over })

    it("computes exclusive tax and a snapshot row with the rate version used", async () => {
      const c = await setup()
      const r = await svc.calculate(ORG, req(c.id))
      if (!r.success) throw new Error(r.error)
      expect(r.data.output.totals).toMatchObject({ taxMinor: 1000n, grossMinor: 11000n })
      expect(r.data.snapshot).toHaveLength(1)
      expect(r.data.snapshot[0]).toMatchObject({ lineId: "l1", position: 0, taxCodeId: c.id, rateBps: TEST_RATE_10, baseMinor: 10000n, taxMinor: 1000n, taxDate: "2026-03-01", rateVersionId: fake.rates[0]?.id })
    })

    it("refuses a date with no rate (TAX_RATE_NOT_EFFECTIVE), never zero", async () => {
      const c = await setup()
      expect(code(await svc.calculate(ORG, req(c.id, { taxDate: "2025-12-31" })))).toBe(Err.TAX_RATE_NOT_EFFECTIVE)
    })

    it("refuses an inactive code and a code of the wrong direction", async () => {
      const c = await setup()
      expect(code(await svc.calculate(ORG, req(c.id, { direction: "PURCHASES" })))).toBe(Err.TAX_DIRECTION_MISMATCH)
      await svc.deactivateCode(PERSON, ORG, c.id)
      expect(code(await svc.calculate(ORG, req(c.id)))).toBe(Err.TAX_CODE_INACTIVE)
    })

    it("a late dated document picks the rate valid on its tax date, a new rate changes nothing stored", async () => {
      const c = await setup()
      const before = await svc.calculate(ORG, req(c.id))
      // The new rate clears the sign-off and drops the code to DRAFT; a person re-signs it.
      await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: TEST_RATE_12, effectiveFrom: "2026-07-01" })
      await activate(c.id)
      const late = await svc.calculate(ORG, req(c.id, { taxDate: "2026-03-01" }))
      const after = await svc.calculate(ORG, req(c.id, { taxDate: "2026-08-01" }))
      if (!before.success || !late.success || !after.success) throw new Error("calc")
      expect(late.data.output.totals.taxMinor).toBe(before.data.output.totals.taxMinor)
      expect(after.data.output.totals.taxMinor).toBe(1200n)
      // the stored snapshot of the earlier document keeps its rate version and amounts
      await svc.writeSnapshot(ORG, "SALES_INVOICE", "00000000-0000-4000-d000-000000000001", before.data.snapshot, tx)
      await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: 1500, effectiveFrom: "2026-10-01" })
      expect(fake.lines[0]).toMatchObject({ rateBps: TEST_RATE_10, taxMinor: 1000n })
    })

    it("a group expands to its members in order and compounds", async () => {
      const a = await mkCode({ code: "A" })
      const b = await mkCode({ code: "B", kind: "TABLE" })
      for (const c of [a, b]) {
        await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: c === a ? 500 : TEST_RATE_10, effectiveFrom: "2026-01-01" })
        await activate(c.id)
      }
      const g = await svc.createGroup(PERSON, ORG, { code: "G", nameEn: "g", nameAr: "g", members: [{ taxCodeId: a.id }, { taxCodeId: b.id, base: "NET_PLUS_PREVIOUS" }] })
      if (!g.success) throw new Error(g.error)
      fake.groups[0]!.status = "ACTIVE"
      const r = await svc.calculate(ORG, { taxDate: "2026-03-01", direction: "SALES", lines: [{ lineId: "l1", amountMinor: 10000n, taxGroupId: g.data.group.id }] })
      if (!r.success) throw new Error(r.error)
      expect(r.data.output.totals.taxMinor).toBe(1550n)
      expect(r.data.snapshot.map((s) => s.position)).toEqual([0, 1])
    })

    it("exempt codes need no rate row and record zero tax", async () => {
      const e = await mkCode({ code: "E", kind: "OTHER", behavior: "EXEMPT" })
      await svc.activateCode(PERSON, ORG, e.id)
      const r = await svc.calculate(ORG, req(e.id))
      if (!r.success) throw new Error(r.error)
      expect(r.data.output.totals.taxMinor).toBe(0n)
      expect(r.data.snapshot[0]?.rateVersionId).toBeNull()
    })

    it("refuses a second snapshot for the same document line", async () => {
      const c = await setup()
      const r = await svc.calculate(ORG, req(c.id))
      if (!r.success) throw new Error("calc")
      const doc = "00000000-0000-4000-d000-000000000009"
      expect((await svc.writeSnapshot(ORG, "SALES_INVOICE", doc, r.data.snapshot, tx)).success).toBe(true)
      expect(code(await svc.writeSnapshot(ORG, "SALES_INVOICE", doc, r.data.snapshot, tx))).toBe(Err.TAX_LINE_SNAPSHOT_EXISTS)
    })

    it("T9: a credit note writes its share of the original snapshot, not a recalculation", async () => {
      const c = await setup()
      const r = await svc.calculate(ORG, req(c.id))
      if (!r.success) throw new Error("calc")
      const inv = "00000000-0000-4000-d000-0000000000a1"
      const cn = "00000000-0000-4000-d000-0000000000a2"
      await svc.writeSnapshot(ORG, "SALES_INVOICE", inv, r.data.snapshot, tx)
      // the rate changes after the invoice; the credit must still use the invoice's snapshot
      await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: TEST_RATE_12, effectiveFrom: "2026-07-01" })
      const base = { originalType: "SALES_INVOICE" as const, originalId: inv, creditType: "SALES_CREDIT_NOTE" as const, creditId: cn, taxDate: "2026-09-01", originalNetMinor: 10000n }
      const res = await svc.reverseSnapshot(ORG, { ...base, creditNetMinor: 5000n, creditTaxMinor: 500n }, tx)
      expect(res.success && res.data.written).toBe(1)
      const row = fake.lines.find((l) => l.documentId === cn)
      expect(row).toMatchObject({ documentType: "SALES_CREDIT_NOTE", rateBps: TEST_RATE_10, baseMinor: 5000n, taxMinor: 500n, taxDate: "2026-09-01", rateVersionId: fake.rates[0]?.id })
      // the original is untouched and a second credit write for the same document is refused
      expect(fake.lines.find((l) => l.documentId === inv)).toMatchObject({ baseMinor: 10000n, taxMinor: 1000n })
      expect(code(await svc.reverseSnapshot(ORG, { ...base, creditNetMinor: 5000n, creditTaxMinor: 500n }, tx))).toBe(Err.TAX_LINE_SNAPSHOT_EXISTS)
    })

    it("T9: an original with no snapshot is a legacy document and nothing is written", async () => {
      const res = await svc.reverseSnapshot(
        ORG,
        { originalType: "SALES_INVOICE", originalId: "00000000-0000-4000-d000-0000000000b1", creditType: "SALES_CREDIT_NOTE", creditId: "00000000-0000-4000-d000-0000000000b2", taxDate: "2026-09-01", originalNetMinor: 10000n, creditNetMinor: 5000n, creditTaxMinor: 700n },
        tx
      )
      expect(res.success && res.data.written).toBe(0)
      expect(fake.lines).toHaveLength(0)
    })

    it("T9: a supplier credit previews its share of a bill line snapshot and writes the same rows later", async () => {
      const c = await setup()
      const r = await svc.calculate(ORG, req(c.id))
      if (!r.success) throw new Error("calc")
      const bill = "00000000-0000-4000-d000-0000000000c1"
      const note = "00000000-0000-4000-d000-0000000000c2"
      await svc.writeSnapshot(ORG, "VENDOR_BILL", bill, r.data.snapshot, tx)
      await svc.createRate(PERSON, ORG, { taxCodeId: c.id, rateBps: TEST_RATE_12, effectiveFrom: "2026-07-01" })
      const shares = [{ key: "0", originalId: bill, lineId: "l1", originalNetMinor: 10000n, creditNetMinor: 2500n }]
      const p = await svc.previewLineReversal(ORG, { originalType: "VENDOR_BILL", shares }, tx)
      if (!p.success) throw new Error("preview")
      expect(p.data.lines.get("0")).toEqual({ recoverableMinor: 250n, nonRecoverableMinor: 0n, withheldMinor: 0n })
      expect(p.data.rows[0]).toMatchObject({ rateBps: TEST_RATE_10, baseMinor: 2500n, taxMinor: 250n })
      // preview writes nothing
      expect(fake.lines.filter((l) => l.documentId === note)).toHaveLength(0)
      const w = await svc.writeReversalRows(ORG, { creditType: "SUPPLIER_CREDIT_NOTE", creditId: note, taxDate: "2026-09-01", rows: p.data.rows }, tx)
      expect(w.success && w.data.written).toBe(1)
      expect(fake.lines.find((l) => l.documentId === note)).toMatchObject({ documentType: "SUPPLIER_CREDIT_NOTE", taxMinor: 250n, taxDate: "2026-09-01" })
      // a legacy bill (no snapshot) is absent from the preview
      const legacy = await svc.previewLineReversal(ORG, { originalType: "VENDOR_BILL", shares: [{ ...shares[0]!, originalId: "00000000-0000-4000-d000-0000000000c9" }] }, tx)
      expect(legacy.success && legacy.data.lines.size).toBe(0)
    })

    it("uses the organization rounding policy unless the request overrides it", async () => {
      const c = await setup()
      fake.policy = { orgId: ORG, roundingMode: "PER_DOCUMENT" }
      const r = await svc.calculate(ORG, req(c.id))
      if (!r.success) throw new Error("calc")
      expect(r.data.roundingMode).toBe("PER_DOCUMENT")
      const o = await svc.calculate(ORG, req(c.id, { roundingMode: "PER_LINE" }))
      if (!o.success) throw new Error("calc")
      expect(o.data.roundingMode).toBe("PER_LINE")
    })
  })
})

describe("planRateInsert and resolveRule wiring", () => {
  it("is shared with the service", () => {
    expect(planRateInsert([], { effectiveFrom: "2026-01-01", effectiveTo: null }).ok).toBe(true)
  })
  const rule = (priority: number, over: Record<string, unknown> = {}) => ({
    id: `r${priority}`,
    priority,
    direction: null,
    documentType: null,
    region: null,
    itemClassId: null,
    partyClassId: null,
    resultTaxCodeId: `c${priority}`,
    resultTaxGroupId: null,
    ...over,
  })
  it("first matching rule by priority wins, null conditions match anything", () => {
    const rules = [rule(20), rule(10, { direction: "PURCHASES" }), rule(5, { itemClassId: "cls-1" })]
    expect(resolveRule(rules, { direction: "SALES", documentType: "SALES_INVOICE" })?.id).toBe("r20")
    expect(resolveRule(rules, { direction: "PURCHASES", documentType: "VENDOR_BILL" })?.id).toBe("r10")
    expect(resolveRule(rules, { direction: "SALES", documentType: "SALES_INVOICE", itemClassId: "cls-1" })?.id).toBe("r5")
  })
  it("a set condition does not match a context without that value", () => {
    expect(resolveRule([rule(1, { partyClassId: "p" })], { direction: "SALES", documentType: "SALES_INVOICE" })).toBeNull()
  })
})

describe("tax service: country pack seed (T6)", () => {
  let fake: Fake
  let svc: ReturnType<typeof createTaxService>
  const writes: TaxAction[] = ["create:tax-code", "create:tax-class", "create:tax-rule", "update:tax-code", "signoff:tax-code"]
  beforeEach(() => {
    fake = new Fake()
    svc = createTaxService({
      repository: fake as unknown as TaxRepository,
      transaction: (fn) => fn(tx),
      authorize: async (actor, _org, action) => (actor === PERSON ? writes.includes(action) : actor === BOT ? writes.slice(0, 3).includes(action) : false),
      activityLog: { record: async () => undefined },
    })
  })

  it("seeds DRAFT codes with no rate, no sign-off, inactive rules, and is idempotent", async () => {
    const first = await svc.seedCountryPack(PERSON, ORG, "EG")
    expect(first.success).toBe(true)
    if (!first.success) return
    expect(first.data.codesCreated).toBeGreaterThan(0)
    expect(first.data.classesCreated).toBeGreaterThan(0)
    expect(first.data.rulesCreated).toBeGreaterThan(0)
    expect(fake.codes.every((c) => c.status === "DRAFT" && c.signedOffBy === null && c.sourceRef === null && c.systemKey)).toBe(true)
    expect(fake.rates).toHaveLength(0)
    expect(fake.rules.every((r) => r.isActive === false)).toBe(true)

    const snapshot = JSON.stringify([fake.codes, fake.classes, fake.rules])
    const second = await svc.seedCountryPack(PERSON, ORG, "EG")
    expect(second.success && second.data.codesCreated + second.data.classesCreated + second.data.rulesCreated).toBe(0)
    expect(JSON.stringify([fake.codes, fake.classes, fake.rules])).toBe(snapshot)
  })

  it("never changes a row the organization edited or signed off, and does not re-create a deleted-then-edited key", async () => {
    await svc.seedCountryPack(PERSON, ORG, "EG")
    const vat = fake.codes.find((c) => c.systemKey === "EG_VAT_STANDARD_OUT")!
    Object.assign(vat, { nameEn: "My VAT", status: "ACTIVE", signedOffBy: PERSON })
    await svc.seedCountryPack(PERSON, ORG, "EG")
    expect(fake.codes.filter((c) => c.systemKey === "EG_VAT_STANDARD_OUT")).toHaveLength(1)
    expect(vat).toMatchObject({ nameEn: "My VAT", status: "ACTIVE", signedOffBy: PERSON })
  })

  it("is scoped to the organization and seeds nothing for an unknown pack", async () => {
    await svc.seedCountryPack(PERSON, ORG, "EG")
    const other = await svc.seedCountryPack(PERSON, OTHER_ORG, "EG")
    expect(other.success && other.data.codesCreated).toBeGreaterThan(0)
    expect(fake.codes.filter((c) => c.orgId === ORG).length).toBe(fake.codes.filter((c) => c.orgId === OTHER_ORG).length)
    const none = await svc.seedCountryPack(PERSON, "00000000-0000-4000-b000-000000000003", "XX")
    expect(none.success && none.data).toEqual({ codesCreated: 0, classesCreated: 0, rulesCreated: 0, skipped: 0 })
  })

  it("needs the code, class and rule create permissions", async () => {
    const r = await svc.seedCountryPack("00000000-0000-4000-c000-0000000000ff", ORG, "EG")
    expect(r.success).toBe(false)
    expect(fake.codes).toHaveLength(0)
  })

  it("seeded codes cannot be activated without a person's sign-off, and a bot cannot sign off", async () => {
    await svc.seedCountryPack(BOT, ORG, "EG")
    const vat = fake.codes.find((c) => c.systemKey === "EG_VAT_STANDARD_OUT")!
    expect((await svc.activateCode(BOT, ORG, vat.id)).success).toBe(false)
    expect((await svc.signOffCode(BOT, ORG, vat.id)).success).toBe(false)
  })
})

describe("ruleCoverage (#1816)", () => {
  let fake: Fake
  let svc: ReturnType<typeof createTaxService>
  const PERMISSIVE = async () => true

  const code = (id: string, status: string) => ({ id, orgId: ORG, code: id, status, direction: "SALES" })
  const rule = (over: Row = {}) => ({
    id: `rule-${Math.random().toString(16).slice(2)}`,
    orgId: ORG,
    priority: 10,
    direction: "SALES",
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    itemClassId: null,
    partyClassId: null,
    resultTaxCodeId: "code-vat",
    resultTaxGroupId: null,
    isActive: true,
    ...over,
  })
  const rate = (taxCodeId: string) => ({
    id: `rate-${taxCodeId}`,
    orgId: ORG,
    taxCodeId,
    rateBps: TEST_RATE_10,
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
  })

  beforeEach(() => {
    fake = new Fake()
    svc = createTaxService({
      repository: fake as unknown as TaxRepository,
      transaction: (fn) => fn(tx),
      authorize: PERMISSIVE,
      activityLog: { record: async () => undefined },
    })
  })

  it("is quiet for an organization with no active code", async () => {
    const r = await svc.ruleCoverage(PERSON, ORG, "SALES", "2026-06-01")
    expect(r.success && r.data.state).toBe("NOT_CONFIGURED")
  })

  it("is quiet for a catch-all rule with an active code and rate", async () => {
    fake.codes.push(code("code-vat", "ACTIVE"))
    fake.rates.push(rate("code-vat"))
    fake.rules.push(rule())
    const r = await svc.ruleCoverage(PERSON, ORG, "SALES", "2026-06-01")
    expect(r.success && r.data.state).toBe("OK")
    expect(r.success && r.data.ruleCount).toBe(1)
  })

  it("names an item class no item carries as the reason nothing can match", async () => {
    fake.codes.push(code("code-vat", "ACTIVE"))
    fake.rates.push(rate("code-vat"))
    fake.rules.push(rule({ itemClassId: "00000000-0000-4000-a000-0000000000ff" }))
    const r = await svc.ruleCoverage(PERSON, ORG, "SALES", "2026-06-01")
    expect(r.success && r.data.state).toBe("UNREACHABLE")
    expect(r.success && r.data.causes).toEqual([{ cause: "UNREACHABLE_ITEM_CLASS", rules: 1 }])
  })

  it("is quiet once an item carries the class", async () => {
    fake.codes.push(code("code-vat", "ACTIVE"))
    fake.rates.push(rate("code-vat"))
    fake.rules.push(rule({ itemClassId: "class-item" }))
    fake.itemClassIds.push({ orgId: ORG, id: "class-item" })
    const r = await svc.ruleCoverage(PERSON, ORG, "SALES", "2026-06-01")
    expect(r.success && r.data.state).toBe("OK")
  })

  it("does not count a BOTH rule for a SALES line, because the classifier compares direction as a string", async () => {
    fake.codes.push(code("code-vat", "ACTIVE"))
    fake.rates.push(rate("code-vat"))
    fake.rules.push(rule({ direction: "BOTH" }))
    const r = await svc.ruleCoverage(PERSON, ORG, "SALES", "2026-06-01")
    expect(r.success && r.data.state).toBe("NO_RULE")
    expect(r.success && r.data.causes).toEqual([{ cause: "NO_RULE_FOR_DIRECTION", rules: 0 }])
  })

  it("counts an active rule whose code has no rate in effect today", async () => {
    fake.codes.push(code("code-vat", "ACTIVE"))
    fake.rules.push(rule())
    const r = await svc.ruleCoverage(PERSON, ORG, "SALES", "2026-06-01")
    expect(r.success && r.data.state).toBe("UNREACHABLE")
    expect(r.success && r.data.causes).toEqual([{ cause: "NO_EFFECTIVE_RATE", rules: 1 }])
  })

  it("refuses an actor without list:tax-rule", async () => {
    svc = createTaxService({
      repository: fake as unknown as TaxRepository,
      transaction: (fn) => fn(tx),
      authorize: async () => false,
      activityLog: { record: async () => undefined },
    })
    const r = await svc.ruleCoverage(PERSON, ORG, "SALES", "2026-06-01")
    expect(r.success).toBe(false)
  })
})
