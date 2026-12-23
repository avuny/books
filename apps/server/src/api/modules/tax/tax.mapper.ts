import type {
  TaxClassDto,
  TaxCodeDto,
  TaxGroupDto,
  TaxPartyProfileDto,
  TaxRateDto,
  TaxRuleDto,
} from "@avuny/contracts"
import type { TaxClass, TaxCode, TaxGroup, TaxGroupMember, TaxPartyProfile, TaxRate, TaxRule } from "@avuny/db"

export const toTaxCodeDto = (row: TaxCode): TaxCodeDto => ({
  id: row.id,
  code: row.code,
  nameEn: row.nameEn,
  nameAr: row.nameAr,
  nameTranslations: row.nameTranslations ?? {},
  kind: row.kind as TaxCodeDto["kind"],
  direction: row.direction as TaxCodeDto["direction"],
  behavior: row.behavior as TaxCodeDto["behavior"],
  withholdingBase: (row.withholdingBase as TaxCodeDto["withholdingBase"]) ?? null,
  recoverable: row.recoverable,
  status: row.status as TaxCodeDto["status"],
  sourceRef: row.sourceRef ?? null,
  systemKey: row.systemKey ?? null,
  signedOffBy: row.signedOffBy ?? null,
  signedOffAt: row.signedOffAt ? row.signedOffAt.toISOString() : null,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
})

export const toTaxRateDto = (row: TaxRate): TaxRateDto => ({
  id: row.id,
  taxCodeId: row.taxCodeId,
  rateBps: row.rateBps,
  effectiveFrom: row.effectiveFrom,
  effectiveTo: row.effectiveTo ?? null,
  note: row.note ?? null,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
})

export const toTaxGroupDto = (group: TaxGroup, members: readonly TaxGroupMember[]): TaxGroupDto => ({
  id: group.id,
  code: group.code,
  nameEn: group.nameEn,
  nameAr: group.nameAr,
  nameTranslations: group.nameTranslations ?? {},
  status: group.status as TaxGroupDto["status"],
  members: members.map((m) => ({
    taxCodeId: m.taxCodeId,
    position: m.position,
    base: m.base as "NET" | "NET_PLUS_PREVIOUS",
  })),
  createdAt: group.createdAt.toISOString(),
  updatedAt: group.updatedAt.toISOString(),
})

export const toTaxClassDto = (row: TaxClass): TaxClassDto => ({
  id: row.id,
  kind: row.kind as TaxClassDto["kind"],
  code: row.code,
  nameEn: row.nameEn,
  nameAr: row.nameAr,
  nameTranslations: row.nameTranslations ?? {},
  isActive: row.isActive,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
})

export const toTaxRuleDto = (row: TaxRule): TaxRuleDto => ({
  id: row.id,
  priority: row.priority,
  effectiveFrom: row.effectiveFrom,
  effectiveTo: row.effectiveTo ?? null,
  direction: (row.direction as TaxRuleDto["direction"]) ?? null,
  documentType: (row.documentType as TaxRuleDto["documentType"]) ?? null,
  region: row.region ?? null,
  itemClassId: row.itemClassId ?? null,
  partyClassId: row.partyClassId ?? null,
  resultTaxCodeId: row.resultTaxCodeId ?? null,
  resultTaxGroupId: row.resultTaxGroupId ?? null,
  isActive: row.isActive,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
})

export const toTaxPartyProfileDto = (row: TaxPartyProfile): TaxPartyProfileDto => ({
  id: row.id,
  partyId: row.partyId,
  registrationNumber: row.registrationNumber ?? null,
  taxOffice: row.taxOffice ?? null,
  partyClassId: row.partyClassId ?? null,
  withholdingApplies: row.withholdingApplies,
  exemptionReference: row.exemptionReference ?? null,
  exemptionValidFrom: row.exemptionValidFrom ?? null,
  exemptionValidTo: row.exemptionValidTo ?? null,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
})
