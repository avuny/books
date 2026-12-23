import { z } from "@avuny/zod"
import { TranslationMapSchema, TranslationWriteMapSchema } from "../translations/schemas.js"
import {
  TAX_BEHAVIORS,
  TAX_CLASS_KINDS,
  TAX_CODE_KINDS,
  TAX_CODE_MAX_LENGTH,
  TAX_CODE_STATUSES,
  TAX_COMPONENT_BASES,
  TAX_DATE_PATTERN,
  TAX_DIRECTIONS,
  TAX_DOCUMENT_TYPES,
  TAX_GROUP_MAX_MEMBERS,
  TAX_NAME_MAX_LENGTH,
  TAX_NOTE_MAX_LENGTH,
  TAX_RATE_BPS_MAX,
  TAX_RATE_BPS_MIN,
  TAX_REFERENCE_MAX_LENGTH,
  TAX_REGION_MAX_LENGTH,
  TAX_REGISTRATION_NUMBER_MAX_LENGTH,
  TAX_ROUNDING_MODES,
  TAX_SOURCE_REF_MAX_LENGTH,
  TAX_WITHHOLDING_BASES,
} from "./constants.js"

const id = z.string().uuid()
const timestamp = z.string().datetime()
const dateString = z.string().regex(new RegExp(TAX_DATE_PATTERN), "Expected YYYY-MM-DD")
/** Money travels as a decimal string of minor units: the calculator is bigint only (T2). */
const minorUnits = z.string().regex(/^-?\d+$/, "Expected an integer string of minor units")
const code = z.string().trim().min(1).max(TAX_CODE_MAX_LENGTH)
const name = z.string().trim().min(1).max(TAX_NAME_MAX_LENGTH)

export const TaxCodeKindSchema = z.enum(TAX_CODE_KINDS)
export const TaxDirectionSchema = z.enum(TAX_DIRECTIONS)
export const TaxBehaviorSchema = z.enum(TAX_BEHAVIORS)
export const TaxCodeStatusSchema = z.enum(TAX_CODE_STATUSES)
export const TaxClassKindSchema = z.enum(TAX_CLASS_KINDS)
export const TaxDocumentTypeSchema = z.enum(TAX_DOCUMENT_TYPES)
export const TaxRoundingModeSchema = z.enum(TAX_ROUNDING_MODES)
export const TaxComponentBaseSchema = z.enum(TAX_COMPONENT_BASES)
export const TaxWithholdingBaseSchema = z.enum(TAX_WITHHOLDING_BASES)

/* ---------- codes ---------- */

export const TaxCodeDtoSchema = z.object({
  id,
  code: z.string(),
  nameEn: z.string(),
  nameAr: z.string(),
  /**
   * Non-base locale names (#2075). `nameEn` is the base; `ar` here wins over
   * `nameAr`. Optional on the type and always emitted by the mapper, for the
   * reason the unit DTO records: whether the API emits the field is a fact
   * about the mapper, and the runtime guarantee is tested where it lives.
   */
  nameTranslations: TranslationMapSchema.optional(),
  kind: TaxCodeKindSchema,
  direction: TaxDirectionSchema,
  behavior: TaxBehaviorSchema,
  withholdingBase: TaxWithholdingBaseSchema.nullable(),
  recoverable: z.boolean(),
  status: TaxCodeStatusSchema,
  sourceRef: z.string().nullable(),
  systemKey: z.string().nullable(),
  signedOffBy: id.nullable(),
  signedOffAt: timestamp.nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type TaxCodeDto = z.infer<typeof TaxCodeDtoSchema>

export const CreateTaxCodeSchema = z.object({
  code,
  nameEn: name,
  nameAr: name,
  /** Write map for non-base locales; `en` means the base `nameEn`. */
  nameTranslations: TranslationWriteMapSchema.optional(),
  kind: TaxCodeKindSchema,
  direction: TaxDirectionSchema,
  behavior: TaxBehaviorSchema,
  withholdingBase: TaxWithholdingBaseSchema.optional(),
  recoverable: z.boolean().optional(),
  sourceRef: z.string().trim().max(TAX_SOURCE_REF_MAX_LENGTH).optional(),
})
export type CreateTaxCodeInput = z.infer<typeof CreateTaxCodeSchema>

export const UpdateTaxCodeSchema = z
  .object({
    nameEn: name.optional(),
    nameAr: name.optional(),
    /** Write map for non-base locales. */
    nameTranslations: TranslationWriteMapSchema.optional(),
    recoverable: z.boolean().optional(),
    sourceRef: z.string().trim().max(TAX_SOURCE_REF_MAX_LENGTH).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "At least one field must be provided for update")
export type UpdateTaxCodeInput = z.infer<typeof UpdateTaxCodeSchema>

export const TaxCodeListResponseSchema = z.object({
  items: z.array(TaxCodeDtoSchema),
})
export type TaxCodeListResponse = z.infer<typeof TaxCodeListResponseSchema>

/* ---------- rates ---------- */

export const TaxRateDtoSchema = z.object({
  id,
  taxCodeId: id,
  rateBps: z.number().int(),
  effectiveFrom: dateString,
  effectiveTo: dateString.nullable(),
  note: z.string().nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type TaxRateDto = z.infer<typeof TaxRateDtoSchema>

export const CreateTaxRateSchema = z.object({
  taxCodeId: id,
  rateBps: z.number().int().min(TAX_RATE_BPS_MIN).max(TAX_RATE_BPS_MAX),
  effectiveFrom: dateString,
  effectiveTo: dateString.nullable().optional(),
  note: z.string().trim().max(TAX_NOTE_MAX_LENGTH).optional(),
})
export type CreateTaxRateInput = z.infer<typeof CreateTaxRateSchema>

export const TaxRateListResponseSchema = z.object({
  items: z.array(TaxRateDtoSchema),
})
export type TaxRateListResponse = z.infer<typeof TaxRateListResponseSchema>

/* ---------- groups ---------- */

export const TaxGroupMemberDtoSchema = z.object({
  taxCodeId: id,
  position: z.number().int(),
  base: TaxComponentBaseSchema,
})
export type TaxGroupMemberDto = z.infer<typeof TaxGroupMemberDtoSchema>

export const TaxGroupDtoSchema = z.object({
  id,
  code: z.string(),
  nameEn: z.string(),
  nameAr: z.string(),
  /**
   * Non-base locale names (#2075). `nameEn` is the base; `ar` here wins over
   * `nameAr`. Optional on the type and always emitted by the mapper, for the
   * reason the unit DTO records: whether the API emits the field is a fact
   * about the mapper, and the runtime guarantee is tested where it lives.
   */
  nameTranslations: TranslationMapSchema.optional(),
  status: TaxCodeStatusSchema,
  members: z.array(TaxGroupMemberDtoSchema),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type TaxGroupDto = z.infer<typeof TaxGroupDtoSchema>

const groupMemberInput = z.object({
  taxCodeId: id,
  base: TaxComponentBaseSchema.optional(),
})

export const CreateTaxGroupSchema = z.object({
  code,
  nameEn: name,
  nameAr: name,
  /** Write map for non-base locales; `en` means the base `nameEn`. */
  nameTranslations: TranslationWriteMapSchema.optional(),
  members: z.array(groupMemberInput).min(1).max(TAX_GROUP_MAX_MEMBERS),
})
export type CreateTaxGroupInput = z.infer<typeof CreateTaxGroupSchema>

export const UpdateTaxGroupSchema = z
  .object({
    nameEn: name.optional(),
    nameAr: name.optional(),
    /** Write map for non-base locales. */
    nameTranslations: TranslationWriteMapSchema.optional(),
    members: z.array(groupMemberInput).min(1).max(TAX_GROUP_MAX_MEMBERS).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "At least one field must be provided for update")
export type UpdateTaxGroupInput = z.infer<typeof UpdateTaxGroupSchema>

export const TaxGroupListResponseSchema = z.object({
  items: z.array(TaxGroupDtoSchema),
})
export type TaxGroupListResponse = z.infer<typeof TaxGroupListResponseSchema>

/* ---------- classes ---------- */

export const TaxClassDtoSchema = z.object({
  id,
  kind: TaxClassKindSchema,
  code: z.string(),
  nameEn: z.string(),
  nameAr: z.string(),
  /**
   * Non-base locale names (#2075). `nameEn` is the base; `ar` here wins over
   * `nameAr`. Optional on the type and always emitted by the mapper, for the
   * reason the unit DTO records: whether the API emits the field is a fact
   * about the mapper, and the runtime guarantee is tested where it lives.
   */
  nameTranslations: TranslationMapSchema.optional(),
  isActive: z.boolean(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type TaxClassDto = z.infer<typeof TaxClassDtoSchema>

export const CreateTaxClassSchema = z.object({
  kind: TaxClassKindSchema,
  code,
  nameEn: name,
  nameAr: name,
  /** Write map for non-base locales; `en` means the base `nameEn`. */
  nameTranslations: TranslationWriteMapSchema.optional(),
})
export type CreateTaxClassInput = z.infer<typeof CreateTaxClassSchema>

export const UpdateTaxClassSchema = z
  .object({
    nameEn: name.optional(),
    nameAr: name.optional(),
    /** Write map for non-base locales. */
    nameTranslations: TranslationWriteMapSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "At least one field must be provided for update")
export type UpdateTaxClassInput = z.infer<typeof UpdateTaxClassSchema>

export const TaxClassListResponseSchema = z.object({
  items: z.array(TaxClassDtoSchema),
})
export type TaxClassListResponse = z.infer<typeof TaxClassListResponseSchema>

/* ---------- rules ---------- */

export const TaxRuleDtoSchema = z.object({
  id,
  priority: z.number().int(),
  effectiveFrom: dateString,
  effectiveTo: dateString.nullable(),
  direction: TaxDirectionSchema.nullable(),
  documentType: TaxDocumentTypeSchema.nullable(),
  region: z.string().nullable(),
  itemClassId: id.nullable(),
  partyClassId: id.nullable(),
  resultTaxCodeId: id.nullable(),
  resultTaxGroupId: id.nullable(),
  isActive: z.boolean(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type TaxRuleDto = z.infer<typeof TaxRuleDtoSchema>

const ruleFields = {
  priority: z.number().int().min(0),
  effectiveFrom: dateString,
  effectiveTo: dateString.nullable().optional(),
  direction: TaxDirectionSchema.nullable().optional(),
  documentType: TaxDocumentTypeSchema.nullable().optional(),
  region: z.string().trim().max(TAX_REGION_MAX_LENGTH).nullable().optional(),
  itemClassId: id.nullable().optional(),
  partyClassId: id.nullable().optional(),
  resultTaxCodeId: id.nullable().optional(),
  resultTaxGroupId: id.nullable().optional(),
} as const

export const CreateTaxRuleSchema = z.object(ruleFields)
export type CreateTaxRuleInput = z.infer<typeof CreateTaxRuleSchema>

export const UpdateTaxRuleSchema = z
  .object({
    priority: ruleFields.priority.optional(),
    effectiveFrom: ruleFields.effectiveFrom.optional(),
    effectiveTo: ruleFields.effectiveTo,
    direction: ruleFields.direction,
    documentType: ruleFields.documentType,
    region: ruleFields.region,
    itemClassId: ruleFields.itemClassId,
    partyClassId: ruleFields.partyClassId,
    resultTaxCodeId: ruleFields.resultTaxCodeId,
    resultTaxGroupId: ruleFields.resultTaxGroupId,
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "At least one field must be provided for update")
export type UpdateTaxRuleInput = z.infer<typeof UpdateTaxRuleSchema>

export const TaxRuleListResponseSchema = z.object({
  items: z.array(TaxRuleDtoSchema),
})
export type TaxRuleListResponse = z.infer<typeof TaxRuleListResponseSchema>

/* ---------- party profiles ---------- */

export const TaxPartyProfileDtoSchema = z.object({
  id,
  partyId: id,
  registrationNumber: z.string().nullable(),
  taxOffice: z.string().nullable(),
  partyClassId: id.nullable(),
  withholdingApplies: z.boolean(),
  exemptionReference: z.string().nullable(),
  exemptionValidFrom: dateString.nullable(),
  exemptionValidTo: dateString.nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type TaxPartyProfileDto = z.infer<typeof TaxPartyProfileDtoSchema>

export const UpsertTaxPartyProfileSchema = z.object({
  partyId: id,
  registrationNumber: z.string().trim().max(TAX_REGISTRATION_NUMBER_MAX_LENGTH).nullable().optional(),
  taxOffice: z.string().trim().max(TAX_NAME_MAX_LENGTH).nullable().optional(),
  partyClassId: id.nullable().optional(),
  withholdingApplies: z.boolean().optional(),
  exemptionReference: z.string().trim().max(TAX_REFERENCE_MAX_LENGTH).nullable().optional(),
  exemptionValidFrom: dateString.nullable().optional(),
  exemptionValidTo: dateString.nullable().optional(),
})
export type UpsertTaxPartyProfileInput = z.infer<typeof UpsertTaxPartyProfileSchema>

export const TaxPartyProfileListResponseSchema = z.object({
  items: z.array(TaxPartyProfileDtoSchema),
})
export type TaxPartyProfileListResponse = z.infer<typeof TaxPartyProfileListResponseSchema>

/* ---------- policy ---------- */

export const TaxPolicyDtoSchema = z.object({
  roundingMode: TaxRoundingModeSchema,
})
export type TaxPolicyDto = z.infer<typeof TaxPolicyDtoSchema>

export const UpdateTaxPolicySchema = z.object({
  roundingMode: TaxRoundingModeSchema,
})
export type UpdateTaxPolicyInput = z.infer<typeof UpdateTaxPolicySchema>

/* ---------- calculation preview ---------- */

export const TaxCalculatePreviewSchema = z.object({
  direction: TaxDirectionSchema,
  taxDate: dateString,
  roundingMode: TaxRoundingModeSchema.optional(),
  lines: z
    .array(
      z.object({
        lineId: z.string().min(1),
        amountMinor: minorUnits,
        taxCodeId: id.optional(),
        taxGroupId: id.optional(),
      })
    )
    .min(1),
})
export type TaxCalculatePreviewInput = z.infer<typeof TaxCalculatePreviewSchema>

export const TaxComponentResultDtoSchema = z.object({
  taxCodeId: id,
  behavior: TaxBehaviorSchema,
  rateBps: z.number().int(),
  baseMinor: z.string(),
  taxMinor: z.string(),
})

export const TaxLineResultDtoSchema = z.object({
  lineId: z.string(),
  netMinor: z.string(),
  taxMinor: z.string(),
  grossMinor: z.string(),
  withheldMinor: z.string(),
  components: z.array(TaxComponentResultDtoSchema),
})

export const TaxCalculateResponseSchema = z.object({
  roundingMode: TaxRoundingModeSchema,
  lines: z.array(TaxLineResultDtoSchema),
  totals: z.object({
    netMinor: z.string(),
    taxMinor: z.string(),
    grossMinor: z.string(),
    withheldMinor: z.string(),
    netDueMinor: z.string(),
  }),
  byCode: z.array(
    z.object({
      taxCodeId: id,
      behavior: TaxBehaviorSchema,
      baseMinor: z.string(),
      taxMinor: z.string(),
    })
  ),
})
export type TaxCalculateResponse = z.infer<typeof TaxCalculateResponseSchema>

/**
 * Whether this organization's tax configuration can resolve anything for a direction (#1816). The state and
 * the causes are computed on the server from the rows the classifier reads; the words live in the locale
 * files under `coverage`, so the screen never assembles a sentence of its own.
 */
export const TaxRuleCoverageSchema = z.object({
  direction: TaxDirectionSchema,
  state: z.enum(["NOT_CONFIGURED", "NO_RULE", "UNREACHABLE", "OK"]),
  ruleCount: z.number().int().nonnegative(),
  causes: z.array(
    z.object({
      cause: z.enum([
        "NO_RULE_FOR_DIRECTION",
        "UNREACHABLE_ITEM_CLASS",
        "UNREACHABLE_PARTY_CLASS",
        "NO_EFFECTIVE_RATE",
      ]),
      rules: z.number().int().nonnegative(),
    })
  ),
})
export type TaxRuleCoverageDto = z.infer<typeof TaxRuleCoverageSchema>
