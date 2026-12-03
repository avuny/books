/**
 * Egypt country pack (docs/modules/tax/SEED-EGYPT.md). STRUCTURE ONLY.
 *
 * Nothing here is a statutory figure (T4, T6, D-TAX-3): the pack has no rate, no bracket, no threshold
 * and no source reference. Every code is seeded DRAFT with no sign-off and no rate rows, so no document
 * can use it until a person enters the rate with its source and signs it off. Every rule is seeded
 * inactive. Rule effective dates are placeholders to be set when a person reviews the rule.
 */
import type { TaxBehavior, TaxClassKind, TaxCodeKind, TaxDirection, TaxWithholdingBase } from "../constants.js"

export type TaxPackCode = {
  systemKey: string
  kind: TaxCodeKind
  behavior: TaxBehavior
  direction: TaxDirection
  recoverable: boolean
  withholdingBase: TaxWithholdingBase | null
  nameEn: string
  nameAr: string
}

export type TaxPackClass = { kind: TaxClassKind; code: string; nameEn: string; nameAr: string }

export type TaxPackRule = {
  priority: number
  direction: TaxDirection
  itemClassCode?: string
  partyClassCode?: string
  resultCodeKey: string
}

export type TaxPack = {
  id: string
  codes: readonly TaxPackCode[]
  classes: readonly TaxPackClass[]
  rules: readonly TaxPackRule[]
}

const vat = (
  systemKey: string,
  behavior: TaxBehavior,
  direction: TaxDirection,
  recoverable: boolean,
  nameEn: string,
  nameAr: string
): TaxPackCode => ({ systemKey, kind: "VAT", behavior, direction, recoverable, withholdingBase: null, nameEn, nameAr })

const wht = (systemKey: string, nameEn: string, nameAr: string): TaxPackCode => ({
  systemKey,
  kind: "WITHHOLDING",
  behavior: "WITHHELD",
  direction: "BOTH",
  recoverable: true,
  withholdingBase: "NET",
  nameEn,
  nameAr,
})

export const EGYPT_TAX_PACK_ID = "EG"

/** First rule priority of the pack. A pack rule is skipped when its priority is already taken. */
export const EGYPT_RULE_PRIORITY_START = 9000
/** Placeholder start date of the pack rules, set by a person when the rule is reviewed. */
export const EGYPT_RULE_PLACEHOLDER_FROM = "2000-01-01"

export const EGYPT_TAX_PACK: TaxPack = {
  id: EGYPT_TAX_PACK_ID,
  codes: [
    vat("EG_VAT_STANDARD_OUT", "ADDED", "SALES", true, "VAT standard (sales)", "ضريبة القيمة المضافة العادية (مبيعات)"),
    vat("EG_VAT_STANDARD_IN", "ADDED", "PURCHASES", true, "VAT standard (purchases, recoverable)", "ضريبة القيمة المضافة العادية (مشتريات، قابلة للاسترداد)"),
    vat("EG_VAT_ZERO", "ZERO_RATED", "BOTH", true, "VAT zero rated", "ضريبة القيمة المضافة بنسبة صفر"),
    vat("EG_VAT_EXEMPT", "EXEMPT", "BOTH", true, "VAT exempt", "معفى من ضريبة القيمة المضافة"),
    vat("EG_VAT_NONRECOVERABLE_IN", "ADDED", "PURCHASES", false, "VAT standard (purchases, not recoverable)", "ضريبة القيمة المضافة العادية (مشتريات، غير قابلة للاسترداد)"),
    wht("EG_WHT_GOODS", "Withholding on goods", "الخصم من المنبع على السلع"),
    wht("EG_WHT_SERVICES", "Withholding on services", "الخصم من المنبع على الخدمات"),
    wht("EG_WHT_CONTRACTING", "Withholding on contracting", "الخصم من المنبع على المقاولات"),
    wht("EG_WHT_PROFESSIONAL", "Withholding on professional fees", "الخصم من المنبع على الأتعاب المهنية"),
    {
      systemKey: "EG_TABLE_TAX",
      kind: "TABLE",
      behavior: "ADDED",
      direction: "SALES",
      recoverable: true,
      withholdingBase: null,
      nameEn: "Table tax",
      nameAr: "ضريبة الجدول",
    },
    {
      systemKey: "EG_STAMP_DUTY",
      kind: "STAMP",
      behavior: "ADDED",
      direction: "BOTH",
      recoverable: true,
      withholdingBase: null,
      nameEn: "Stamp duty",
      nameAr: "ضريبة الدمغة",
    },
    {
      systemKey: "EG_PAYROLL_INCOME",
      kind: "INCOME",
      behavior: "WITHHELD",
      direction: "PAYROLL",
      recoverable: true,
      withholdingBase: "GROSS",
      nameEn: "Payroll income tax",
      nameAr: "ضريبة الدخل على المرتبات",
    },
  ],
  classes: [
    { kind: "ITEM", code: "EG_ITEM_STANDARD", nameEn: "Standard rated", nameAr: "خاضع للنسبة العادية" },
    { kind: "ITEM", code: "EG_ITEM_ZERO_RATED", nameEn: "Zero rated", nameAr: "خاضع لنسبة الصفر" },
    { kind: "ITEM", code: "EG_ITEM_EXEMPT", nameEn: "Exempt", nameAr: "معفى" },
    { kind: "ITEM", code: "EG_ITEM_TABLE_TAX", nameEn: "Table tax category", nameAr: "فئة ضريبة الجدول" },
    { kind: "PARTY", code: "EG_PARTY_REGISTERED", nameEn: "Registered", nameAr: "مسجل" },
    { kind: "PARTY", code: "EG_PARTY_UNREGISTERED", nameEn: "Unregistered", nameAr: "غير مسجل" },
    { kind: "PARTY", code: "EG_PARTY_WITHHOLDING_AGENT", nameEn: "Withholding agent", nameAr: "جهة خصم" },
    { kind: "PARTY", code: "EG_PARTY_EXEMPT_CERT", nameEn: "Exempt with certificate", nameAr: "معفى بشهادة" },
  ],
  /** The exempt party rule comes first, then the item class rules. Table tax and withholding have no default rule. */
  rules: [
    { priority: 9000, direction: "SALES", partyClassCode: "EG_PARTY_EXEMPT_CERT", resultCodeKey: "EG_VAT_EXEMPT" },
    { priority: 9010, direction: "SALES", itemClassCode: "EG_ITEM_STANDARD", resultCodeKey: "EG_VAT_STANDARD_OUT" },
    { priority: 9020, direction: "PURCHASES", itemClassCode: "EG_ITEM_STANDARD", resultCodeKey: "EG_VAT_STANDARD_IN" },
    { priority: 9030, direction: "SALES", itemClassCode: "EG_ITEM_ZERO_RATED", resultCodeKey: "EG_VAT_ZERO" },
    { priority: 9040, direction: "PURCHASES", itemClassCode: "EG_ITEM_ZERO_RATED", resultCodeKey: "EG_VAT_ZERO" },
    { priority: 9050, direction: "SALES", itemClassCode: "EG_ITEM_EXEMPT", resultCodeKey: "EG_VAT_EXEMPT" },
    { priority: 9060, direction: "PURCHASES", itemClassCode: "EG_ITEM_EXEMPT", resultCodeKey: "EG_VAT_EXEMPT" },
  ],
}

/** Country packs by id. A pack is a data file, not code: organizations outside Egypt get none. */
export const TAX_COUNTRY_PACKS: Readonly<Record<string, TaxPack>> = { [EGYPT_TAX_PACK_ID]: EGYPT_TAX_PACK }
