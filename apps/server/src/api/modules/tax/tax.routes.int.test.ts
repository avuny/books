import { beforeAll, describe, expect, it } from "vitest"
import type {
  TaxCalculateResponse,
  TaxReconciliationReport,
  VatSummaryReport,
  WithholdingReport,
  TaxLinesReport,
  TaxClassDto,
  TaxClassListResponse,
  TaxCodeDto,
  TaxCodeListResponse,
  TaxGroupDto,
  TaxGroupListResponse,
  TaxPolicyDto,
  TaxRateDto,
  TaxRuleDto,
} from "@avuny/contracts"
import { TaxErrorCode } from "@avuny/contracts"
import { TranslationErrorCode } from "@avuny/contracts/translations"
import { taxClasses, taxCodes, taxGroupMembers, taxGroups } from "@avuny/db"
import { db } from "../../db.js"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/** TEST rates only, not statutory figures. */
const TEST_RATE_10 = 1000

describe("tax routes (integration)", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("rejects unauthenticated requests", async () => {
    const base = "/tax/organizations/00000000-0000-0000-0000-000000000000/tax/codes"
    expectFailure(await t.anonymous.get(base), 401)
    expectFailure(await t.anonymous.post(base, { json: {} }), 401)
  })

  it("runs the code lifecycle: draft, rate, sign-off, activate, deactivate, delete rules", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/tax/organizations/${org.id}/tax`

    const created = expectOk(
      await owner.api.post<TaxCodeDto>(`${base}/codes`, {
        json: {
          code: "TEST-VAT",
          nameEn: "Test VAT",
          nameAr: "ضريبة اختبار",
          kind: "VAT",
          direction: "SALES",
          behavior: "ADDED",
        },
      }),
      201
    )
    expect(created).toMatchObject({ code: "TEST-VAT", status: "DRAFT", signedOffBy: null })

    const list = expectOk(await owner.api.get<TaxCodeListResponse>(`${base}/codes`), 200)
    expect(list.items.some((c) => c.id === created.id)).toBe(true)

    const renamed = expectOk(
      await owner.api.patch<TaxCodeDto>(`${base}/codes/${created.id}`, { json: { nameEn: "Test VAT 10" } }),
      200
    )
    expect(renamed.nameEn).toBe("Test VAT 10")

    // A statutory kind cannot be activated before the sign-off (T6, D-TAX-3).
    expectFailure(
      await owner.api.post(`${base}/codes/${created.id}/activate`, {}),
      422,
      TaxErrorCode.TAX_SIGNOFF_REQUIRED
    )

    const rate = expectOk(
      await owner.api.post<TaxRateDto>(`${base}/rates`, {
        json: { taxCodeId: created.id, rateBps: TEST_RATE_10, effectiveFrom: "2026-01-01" },
      }),
      201
    )
    expect(rate.rateBps).toBe(TEST_RATE_10)

    // Sign-off after the rate set is final: adding a rate clears an earlier sign-off.
    const signed = expectOk(await owner.api.post<TaxCodeDto>(`${base}/codes/${created.id}/signoff`, {}), 200)
    expect(signed.signedOffBy).not.toBeNull()

    const active = expectOk(await owner.api.post<TaxCodeDto>(`${base}/codes/${created.id}/activate`, {}), 200)
    expect(active.status).toBe("ACTIVE")

    // A used or non-draft code is never deleted (T15).
    expectFailure(
      await owner.api.delete(`${base}/codes/${created.id}`),
      422,
      TaxErrorCode.TAX_CODE_NOT_DRAFT
    )

    // The calculation preview writes nothing and returns minor units as strings.
    const preview = expectOk(
      await owner.api.post<TaxCalculateResponse>(`${base}/calculate`, {
        json: {
          direction: "SALES",
          taxDate: "2026-06-01",
          lines: [{ lineId: "l1", amountMinor: "10000", taxCodeId: created.id }],
        },
      }),
      200
    )
    expect(preview.totals).toMatchObject({
      netMinor: "10000",
      taxMinor: "1000",
      grossMinor: "11000",
      withheldMinor: "0",
      netDueMinor: "11000",
    })
    expect(preview.lines[0]?.components[0]).toMatchObject({ taxCodeId: created.id, rateBps: TEST_RATE_10 })

    const off = expectOk(await owner.api.post<TaxCodeDto>(`${base}/codes/${created.id}/deactivate`, {}), 200)
    expect(off.status).toBe("INACTIVE")

    // An inactive code has no rate for new calculations (T15: existing documents keep it).
    expectFailure(
      await owner.api.post(`${base}/calculate`, {
        json: {
          direction: "SALES",
          taxDate: "2026-06-01",
          lines: [{ lineId: "l1", amountMinor: "10000", taxCodeId: created.id }],
        },
      }),
      422,
      TaxErrorCode.TAX_CODE_INACTIVE
    )
  })

  it("deletes a draft code that has no rates", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/tax/organizations/${org.id}/tax`
    const created = expectOk(
      await owner.api.post<TaxCodeDto>(`${base}/codes`, {
        json: {
          code: "TEST-DRAFT",
          nameEn: "Draft",
          nameAr: "مسودة",
          kind: "OTHER",
          direction: "BOTH",
          behavior: "ADDED",
        },
      }),
      201
    )
    expectOk(await owner.api.delete(`${base}/codes/${created.id}`), 200)
    expectFailure(await owner.api.get(`${base}/codes/${created.id}`), 404, TaxErrorCode.TAX_CODE_NOT_FOUND)
  })

  it("manages groups, rules, classes, profiles and the policy", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/tax/organizations/${org.id}/tax`

    const code = expectOk(
      await owner.api.post<TaxCodeDto>(`${base}/codes`, {
        json: {
          code: "TEST-GRP",
          nameEn: "Group member",
          nameAr: "عضو مجموعة",
          kind: "OTHER",
          direction: "SALES",
          behavior: "ADDED",
        },
      }),
      201
    )
    expectOk(await owner.api.post(`${base}/codes/${code.id}/activate`, {}), 200)

    const group = expectOk(
      await owner.api.post<TaxGroupDto>(`${base}/groups`, {
        json: { code: "TEST-G", nameEn: "Group", nameAr: "مجموعة", members: [{ taxCodeId: code.id }] },
      }),
      201
    )
    expect(group.status).toBe("DRAFT")
    const groupActive = expectOk(await owner.api.post<TaxGroupDto>(`${base}/groups/${group.id}/activate`, {}), 200)
    expect(groupActive.status).toBe("ACTIVE")
    expectFailure(
      await owner.api.delete(`${base}/groups/${group.id}`),
      422,
      TaxErrorCode.TAX_GROUP_NOT_DRAFT
    )

    const itemClass = expectOk(
      await owner.api.post<TaxClassDto>(`${base}/classes`, {
        json: { kind: "ITEM", code: "STD", nameEn: "Standard", nameAr: "قياسي" },
      }),
      201
    )
    const partyClass = expectOk(
      await owner.api.post<TaxClassDto>(`${base}/classes`, {
        json: { kind: "PARTY", code: "GOV", nameEn: "Government", nameAr: "حكومة" },
      }),
      201
    )

    // A rule needs exactly one result: code or group.
    expectFailure(
      await owner.api.post(`${base}/rules`, {
        json: { priority: 10, effectiveFrom: "2026-01-01", direction: "SALES", resultTaxCodeId: code.id, resultTaxGroupId: group.id },
      }),
      422,
      TaxErrorCode.TAX_RULE_INVALID
    )
    const rule = expectOk(
      await owner.api.post<TaxRuleDto>(`${base}/rules`, {
        json: {
          priority: 10,
          effectiveFrom: "2026-01-01",
          direction: "SALES",
          itemClassId: itemClass.id,
          partyClassId: partyClass.id,
          resultTaxCodeId: code.id,
        },
      }),
      201
    )
    expect(rule.priority).toBe(10)

    // A class referenced by a rule is not deleted.
    expectFailure(
      await owner.api.delete(`${base}/classes/${itemClass.id}`),
      422,
      TaxErrorCode.TAX_CLASS_IN_USE
    )

    const updated = expectOk(
      await owner.api.patch<TaxRuleDto>(`${base}/rules/${rule.id}`, { json: { resultTaxGroupId: group.id, resultTaxCodeId: null } }),
      200
    )
    expect(updated.resultTaxGroupId).toBe(group.id)
    expect(updated.resultTaxCodeId).toBeNull()
    expectOk(await owner.api.delete(`${base}/rules/${rule.id}`), 200)

    // Profiles need a real party; use the organization owner's vendor-free party list is empty, so
    // this org has no parties yet and the profile upsert is exercised in the consumer phases. The
    // endpoints are covered for auth and validation here.
    expectOk(await owner.api.get(`${base}/party-profiles`), 200)

    const policy = expectOk(await owner.api.get<TaxPolicyDto>(`${base}/policy`), 200)
    expect(policy.roundingMode).toBe("PER_LINE")
    const perDoc = expectOk(
      await owner.api.put<TaxPolicyDto>(`${base}/policy`, { json: { roundingMode: "PER_DOCUMENT" } }),
      200
    )
    expect(perDoc.roundingMode).toBe("PER_DOCUMENT")
  })

  it("does not leak codes across organizations", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    const created = expectOk(
      await a.owner.api.post<TaxCodeDto>(`/tax/organizations/${a.org.id}/tax/codes`, {
        json: {
          code: "ONLY-A",
          nameEn: "Only A",
          nameAr: "فقط أ",
          kind: "OTHER",
          direction: "BOTH",
          behavior: "ADDED",
        },
      }),
      201
    )
    const res = await b.owner.api.get(`/tax/organizations/${b.org.id}/tax/codes/${created.id}`)
    expectFailure(res, 404, TaxErrorCode.TAX_CODE_NOT_FOUND)
    const list = expectOk(await b.owner.api.get<TaxCodeListResponse>(`/tax/organizations/${b.org.id}/tax/codes`), 200)
    expect(list.items.some((c) => c.id === created.id)).toBe(false)
  })
  it("carries nameTranslations on class, group and code responses; a one-locale update leaves the other locale intact (#2075)", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/tax/organizations/${org.id}/tax`

    // Create carries the map on the wire; `en` in the write map is the base and is not stored.
    const code = expectOk(
      await owner.api.post<TaxCodeDto>(`${base}/codes`, {
        json: {
          code: "TEST-NT",
          nameEn: "Test name",
          nameAr: "اسم اختبار",
          nameTranslations: { en: "Test name", ar: "اسم اختبار" },
          kind: "OTHER",
          direction: "SALES",
          behavior: "ADDED",
        },
      }),
      201
    )
    expect(code.nameTranslations).toEqual({ ar: "اسم اختبار" })
    const codeRead = expectOk(await owner.api.get<TaxCodeDto>(`${base}/codes/${code.id}`), 200)
    expect(codeRead.nameTranslations).toEqual({ ar: "اسم اختبار" })
    const codeList = expectOk(await owner.api.get<TaxCodeListResponse>(`${base}/codes`), 200)
    expect(codeList.items.find((c) => c.id === code.id)?.nameTranslations).toEqual({ ar: "اسم اختبار" })

    const cls = expectOk(
      await owner.api.post<TaxClassDto>(`${base}/classes`, {
        json: { kind: "ITEM", code: "TEST-NT", nameEn: "Standard test", nameAr: "قياسي اختبار", nameTranslations: { ar: "قياسي اختبار" } },
      }),
      201
    )
    expect(cls.nameTranslations).toEqual({ ar: "قياسي اختبار" })

    const group = expectOk(
      await owner.api.post<TaxGroupDto>(`${base}/groups`, {
        json: { code: "TEST-NT-G", nameEn: "Group test", nameAr: "مجموعة اختبار", nameTranslations: { ar: "مجموعة اختبار" }, members: [{ taxCodeId: code.id }] },
      }),
      201
    )
    expect(group.nameTranslations).toEqual({ ar: "مجموعة اختبار" })
    const groupList = expectOk(await owner.api.get<TaxGroupListResponse>(`${base}/groups`), 200)
    expect(groupList.items.find((g) => g.id === group.id)?.nameTranslations).toEqual({ ar: "مجموعة اختبار" })

    // English-only update (via the map's `en`): Arabic map value and legacy column stay.
    const codeEn = expectOk(
      await owner.api.patch<TaxCodeDto>(`${base}/codes/${code.id}`, { json: { nameTranslations: { en: "Test name renamed" } } }),
      200
    )
    expect(codeEn.nameEn).toBe("Test name renamed")
    expect(codeEn.nameAr).toBe("اسم اختبار")
    expect(codeEn.nameTranslations).toEqual({ ar: "اسم اختبار" })

    const clsEn = expectOk(
      await owner.api.patch<TaxClassDto>(`${base}/classes/${cls.id}`, { json: { nameTranslations: { en: "Standard renamed" } } }),
      200
    )
    expect(clsEn.nameTranslations).toEqual({ ar: "قياسي اختبار" })
    expect(clsEn.nameAr).toBe("قياسي اختبار")

    const groupEn = expectOk(
      await owner.api.patch<TaxGroupDto>(`${base}/groups/${group.id}`, { json: { nameTranslations: { en: "Group renamed" } } }),
      200
    )
    expect(groupEn.nameTranslations).toEqual({ ar: "مجموعة اختبار" })
    expect(groupEn.nameAr).toBe("مجموعة اختبار")

    // Arabic-only update: English base stays, legacy column mirrors the map.
    const codeAr = expectOk(
      await owner.api.patch<TaxCodeDto>(`${base}/codes/${code.id}`, { json: { nameTranslations: { ar: "اسم محدث" } } }),
      200
    )
    expect(codeAr.nameEn).toBe("Test name renamed")
    expect(codeAr.nameAr).toBe("اسم محدث")
    expect(codeAr.nameTranslations).toEqual({ ar: "اسم محدث" })

    // Disagreement and disabled locale are refused at 422 and change nothing stored.
    expectFailure(
      await owner.api.patch(`${base}/classes/${cls.id}`, { json: { nameAr: "أول", nameTranslations: { ar: "ثان" } } }),
      422,
      TranslationErrorCode.TRANSLATION_VALUE_INVALID
    )
    expectFailure(
      await owner.api.patch(`${base}/codes/${code.id}`, { json: { nameTranslations: { fr: "Local" } } }),
      422,
      TranslationErrorCode.TRANSLATION_LOCALE_UNSUPPORTED
    )
    const codeAfter = expectOk(await owner.api.get<TaxCodeDto>(`${base}/codes/${code.id}`), 200)
    expect(codeAfter.nameTranslations).toEqual({ ar: "اسم محدث" })
    const classList = expectOk(await owner.api.get<TaxClassListResponse>(`${base}/classes`), 200)
    expect(classList.items.find((c) => c.id === cls.id)?.nameTranslations).toEqual({ ar: "قياسي اختبار" })
  })
  it("serves rows predating the name_translations column with legacy names and an empty map (#2075)", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/tax/organizations/${org.id}/tax`

    // Rows written before the column existed carry the migration default
    // ('{}') with only the legacy name_en/name_ar set. Insert directly,
    // omitting nameTranslations, to reproduce exactly that stored shape;
    // the route create path dual-writes and cannot produce it.
    const [legacyCode] = await db
      .insert(taxCodes)
      .values({
        orgId: org.id,
        code: "TEST-LEGACY",
        nameEn: "Legacy test",
        nameAr: "قديم اختبار",
        kind: "OTHER",
        direction: "SALES",
        behavior: "ADDED",
      })
      .returning()
    const [legacyClass] = await db
      .insert(taxClasses)
      .values({ orgId: org.id, kind: "ITEM", code: "TEST-LEGACY", nameEn: "Legacy class", nameAr: "فئة قديمة" })
      .returning()
    const [legacyGroup] = await db
      .insert(taxGroups)
      .values({ orgId: org.id, code: "TEST-LEGACY-G", nameEn: "Legacy group", nameAr: "مجموعة قديمة" })
      .returning()
    await db.insert(taxGroupMembers).values({ orgId: org.id, groupId: legacyGroup!.id, taxCodeId: legacyCode!.id, position: 0 })

    const codeRead = expectOk(await owner.api.get<TaxCodeDto>(`${base}/codes/${legacyCode!.id}`), 200)
    expect(codeRead.nameEn).toBe("Legacy test")
    expect(codeRead.nameAr).toBe("قديم اختبار")
    expect(codeRead.nameTranslations).toEqual({})
    const codeList = expectOk(await owner.api.get<TaxCodeListResponse>(`${base}/codes`), 200)
    expect(codeList.items.find((c) => c.id === legacyCode!.id)?.nameTranslations).toEqual({})
    const classList = expectOk(await owner.api.get<TaxClassListResponse>(`${base}/classes`), 200)
    const legacyClassDto = classList.items.find((c) => c.id === legacyClass!.id)
    expect(legacyClassDto?.nameAr).toBe("فئة قديمة")
    expect(legacyClassDto?.nameTranslations).toEqual({})
    const groupList = expectOk(await owner.api.get<TaxGroupListResponse>(`${base}/groups`), 200)
    const legacyGroupDto = groupList.items.find((g) => g.id === legacyGroup!.id)
    expect(legacyGroupDto?.nameAr).toBe("مجموعة قديمة")
    expect(legacyGroupDto?.nameTranslations).toEqual({})

    // A one-locale update on a predating row fills the map and mirrors the
    // legacy column, leaving the English base intact.
    const patched = expectOk(
      await owner.api.patch<TaxCodeDto>(`${base}/codes/${legacyCode!.id}`, { json: { nameTranslations: { ar: "قديم محدث" } } }),
      200
    )
    expect(patched.nameEn).toBe("Legacy test")
    expect(patched.nameAr).toBe("قديم محدث")
    expect(patched.nameTranslations).toEqual({ ar: "قديم محدث" })
  })
  it("serves the tax reports: empty period matches, bad range refused, anonymous refused", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/tax/organizations/${org.id}/tax/reports`
    const period = "from=2026-12-01&to=2026-12-31"

    const vat = expectOk(await owner.api.get<VatSummaryReport>(`${base}/vat-summary?${period}`), 200)
    expect(vat.rows).toEqual([])
    expect(vat.totals.netVatPayableMinor).toBe("0")
    const wht = expectOk(await owner.api.get<WithholdingReport>(`${base}/withholding?${period}`), 200)
    expect(wht.totals).toEqual({ withheldFromUsMinor: "0", withheldByUsMinor: "0" })
    const lines = expectOk(await owner.api.get<TaxLinesReport>(`${base}/tax-lines?${period}&limit=10`), 200)
    expect(lines).toMatchObject({ truncated: false, lines: [] })
    const rec = expectOk(await owner.api.get<TaxReconciliationReport>(`${base}/reconciliation?${period}`), 200)
    expect(rec.balanced).toBe(true)
    expect(rec.rows.map((r) => r.key)).toEqual(["OUTPUT_TAX", "INPUT_TAX", "WITHHOLDING_TAX_RECEIVABLE", "WITHHOLDING_TAX_PAYABLE"])

    const bad = await owner.api.get(`${base}/vat-summary?from=2026-12-31&to=2026-12-01`)
    expect(bad.status).toBeGreaterThanOrEqual(400)
    expect(bad.status).toBeLessThan(500)

    expectFailure(await t.anonymous.get(`${base}/vat-summary?${period}`), 401)
  })
})
