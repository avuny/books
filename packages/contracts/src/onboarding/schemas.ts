import { z } from "@avuny/zod"
import {
  ASSET_HANDOVER_NOTE_MAX_LENGTH,
  ASSET_HANDOVER_STATUSES,
  CHECKLIST_INSTANCE_ITEM_STATUSES,
  CHECKLIST_INSTANCE_NOTES_MAX_LENGTH,
  CHECKLIST_INSTANCE_STATUSES,
  CHECKLIST_ITEM_NOTE_MAX_LENGTH,
  CHECKLIST_ITEM_OWNER_ROLES,
  CHECKLIST_ITEM_TITLE_MAX_LENGTH,
  CHECKLIST_ITEM_TITLE_MIN_LENGTH,
  CHECKLIST_TEMPLATE_DESCRIPTION_MAX_LENGTH,
  CHECKLIST_TEMPLATE_NAME_MAX_LENGTH,
  CHECKLIST_TEMPLATE_NAME_MIN_LENGTH,
  CHECKLIST_TEMPLATE_TYPES,
  FINAL_SETTLEMENT_APPROVAL_NOTE_MAX_LENGTH,
  FINAL_SETTLEMENT_LABEL_MAX_LENGTH,
  FINAL_SETTLEMENT_LABEL_MIN_LENGTH,
  FINAL_SETTLEMENT_LINE_KINDS,
  FINAL_SETTLEMENT_LINE_SOURCE_TYPES,
  FINAL_SETTLEMENT_NOTE_MAX_LENGTH,
  FINAL_SETTLEMENT_STATUSES,
  ONBOARDING_DEFAULT_PAGE,
  ONBOARDING_DEFAULT_PAGE_SIZE,
  ONBOARDING_MAX_PAGE_SIZE,
  ONBOARDING_SEARCH_MAX_LENGTH,
} from "./constants.js"

/* ---------- enums & primitives ---------- */

export const ChecklistTemplateTypeSchema = z.enum(CHECKLIST_TEMPLATE_TYPES)
export const ChecklistItemOwnerRoleSchema = z.enum(
  CHECKLIST_ITEM_OWNER_ROLES
)
export const ChecklistInstanceStatusSchema = z.enum(
  CHECKLIST_INSTANCE_STATUSES
)
export const ChecklistInstanceItemStatusSchema = z.enum(
  CHECKLIST_INSTANCE_ITEM_STATUSES
)
export const FinalSettlementStatusSchema = z.enum(FINAL_SETTLEMENT_STATUSES)
export const FinalSettlementLineKindSchema = z.enum(
  FINAL_SETTLEMENT_LINE_KINDS
)
export const FinalSettlementLineSourceTypeSchema = z.enum(
  FINAL_SETTLEMENT_LINE_SOURCE_TYPES
)
export const AssetHandoverStatusSchema = z.enum(ASSET_HANDOVER_STATUSES)

/** Money in minor units travels as a string (H2); the sign rule lives in the service. */
export const MinorUnitsSchema = z
  .string()
  .regex(/^-?\d+$/, { message: "Amount must be an integer number of minor units" })

const isIsoDate = (s: string): boolean => {
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be YYYY-MM-DD" })
  .refine(isIsoDate, { message: "Date must be a valid date" })

const UuidSchema = z.string().uuid()

/* ---------- checklist templates ---------- */

/**
 * CreateChecklistTemplateSchema — POST body (D-ONB-8: items are nested
 * rows under the template; they have their own table but no registry
 * resource and no separate permission surface).
 * `isActive` defaults to true; an inactive template cannot start new
 * instances.
 */
export const CreateChecklistTemplateSchema = z.object({
  type: ChecklistTemplateTypeSchema,
  nameEn: z
    .string()
    .trim()
    .min(CHECKLIST_TEMPLATE_NAME_MIN_LENGTH)
    .max(CHECKLIST_TEMPLATE_NAME_MAX_LENGTH),
  nameAr: z
    .string()
    .trim()
    .min(CHECKLIST_TEMPLATE_NAME_MIN_LENGTH)
    .max(CHECKLIST_TEMPLATE_NAME_MAX_LENGTH),
  descriptionEn: z
    .string()
    .trim()
    .max(CHECKLIST_TEMPLATE_DESCRIPTION_MAX_LENGTH)
    .nullish(),
  descriptionAr: z
    .string()
    .trim()
    .max(CHECKLIST_TEMPLATE_DESCRIPTION_MAX_LENGTH)
    .nullish(),
  isActive: z.boolean().optional(),
})
export type CreateChecklistTemplateInput = z.infer<
  typeof CreateChecklistTemplateSchema
>

/**
 * UpdateChecklistTemplateSchema — PATCH body.
 * Scalars: omitted = unchanged · null = clear (nullable fields only).
 * The template `type` never changes after creation.
 */
export const UpdateChecklistTemplateSchema = z
  .object({
    nameEn: z
      .string()
      .trim()
      .min(CHECKLIST_TEMPLATE_NAME_MIN_LENGTH)
      .max(CHECKLIST_TEMPLATE_NAME_MAX_LENGTH)
      .optional(),
    nameAr: z
      .string()
      .trim()
      .min(CHECKLIST_TEMPLATE_NAME_MIN_LENGTH)
      .max(CHECKLIST_TEMPLATE_NAME_MAX_LENGTH)
      .optional(),
    descriptionEn: z
      .string()
      .trim()
      .max(CHECKLIST_TEMPLATE_DESCRIPTION_MAX_LENGTH)
      .nullable()
      .optional(),
    descriptionAr: z
      .string()
      .trim()
      .max(CHECKLIST_TEMPLATE_DESCRIPTION_MAX_LENGTH)
      .nullable()
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateChecklistTemplateInput = z.infer<
  typeof UpdateChecklistTemplateSchema
>

export const ChecklistTemplateParamSchema = z.object({
  templateId: UuidSchema,
})
export type ChecklistTemplateParam = z.infer<
  typeof ChecklistTemplateParamSchema
>

export const ChecklistTemplateDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  type: ChecklistTemplateTypeSchema,
  nameEn: z.string(),
  nameAr: z.string(),
  descriptionEn: z.string().nullable(),
  descriptionAr: z.string().nullable(),
  isActive: z.boolean(),
  itemCount: z.number().int().min(0),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type ChecklistTemplateDto = z.infer<typeof ChecklistTemplateDtoSchema>

export const ChecklistTemplateOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(ONBOARDING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(ONBOARDING_MAX_PAGE_SIZE)
    .default(ONBOARDING_DEFAULT_PAGE_SIZE),
  type: ChecklistTemplateTypeSchema.optional(),
  isActive: z.coerce.boolean().optional(),
  search: z.string().trim().max(ONBOARDING_SEARCH_MAX_LENGTH).optional(),
})
export type ChecklistTemplateOffsetListQuery = z.infer<
  typeof ChecklistTemplateOffsetListQuerySchema
>

export const ChecklistTemplateOffsetListResponseSchema = z.object({
  items: z.array(ChecklistTemplateDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type ChecklistTemplateOffsetListResponse = z.infer<
  typeof ChecklistTemplateOffsetListResponseSchema
>

/* ---------- checklist template items (nested) ---------- */

/**
 * CreateChecklistTemplateItemSchema — POST body.
 * `dueOffsetDays` is counted from the instance start date; 0 means the
 * first day. `sortOrder` orders items inside the template; the service
 * appends at the end when omitted.
 */
export const CreateChecklistTemplateItemSchema = z.object({
  titleEn: z
    .string()
    .trim()
    .min(CHECKLIST_ITEM_TITLE_MIN_LENGTH)
    .max(CHECKLIST_ITEM_TITLE_MAX_LENGTH),
  titleAr: z
    .string()
    .trim()
    .min(CHECKLIST_ITEM_TITLE_MIN_LENGTH)
    .max(CHECKLIST_ITEM_TITLE_MAX_LENGTH),
  ownerRole: ChecklistItemOwnerRoleSchema,
  dueOffsetDays: z.number().int().min(0),
  sortOrder: z.number().int().min(0).optional(),
  isRequired: z.boolean().optional(),
})
export type CreateChecklistTemplateItemInput = z.infer<
  typeof CreateChecklistTemplateItemSchema
>

export const UpdateChecklistTemplateItemSchema = z
  .object({
    titleEn: z
      .string()
      .trim()
      .min(CHECKLIST_ITEM_TITLE_MIN_LENGTH)
      .max(CHECKLIST_ITEM_TITLE_MAX_LENGTH)
      .optional(),
    titleAr: z
      .string()
      .trim()
      .min(CHECKLIST_ITEM_TITLE_MIN_LENGTH)
      .max(CHECKLIST_ITEM_TITLE_MAX_LENGTH)
      .optional(),
    ownerRole: ChecklistItemOwnerRoleSchema.optional(),
    dueOffsetDays: z.number().int().min(0).optional(),
    sortOrder: z.number().int().min(0).optional(),
    isRequired: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateChecklistTemplateItemInput = z.infer<
  typeof UpdateChecklistTemplateItemSchema
>

export const ChecklistTemplateItemParamSchema = z.object({
  templateId: UuidSchema,
  itemId: UuidSchema,
})
export type ChecklistTemplateItemParam = z.infer<
  typeof ChecklistTemplateItemParamSchema
>

export const ChecklistTemplateItemDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  templateId: UuidSchema,
  titleEn: z.string(),
  titleAr: z.string(),
  ownerRole: ChecklistItemOwnerRoleSchema,
  dueOffsetDays: z.number().int().min(0),
  sortOrder: z.number().int().min(0),
  isRequired: z.boolean(),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type ChecklistTemplateItemDto = z.infer<
  typeof ChecklistTemplateItemDtoSchema
>

export const ChecklistTemplateItemOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(ONBOARDING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(ONBOARDING_MAX_PAGE_SIZE)
    .default(ONBOARDING_DEFAULT_PAGE_SIZE),
})
export type ChecklistTemplateItemOffsetListQuery = z.infer<
  typeof ChecklistTemplateItemOffsetListQuerySchema
>

export const ChecklistTemplateItemOffsetListResponseSchema = z.object({
  items: z.array(ChecklistTemplateItemDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type ChecklistTemplateItemOffsetListResponse = z.infer<
  typeof ChecklistTemplateItemOffsetListResponseSchema
>

/* ---------- checklist instances ---------- */

/**
 * CreateChecklistInstanceSchema — POST body.
 * Starting an instance snapshots the template's items (titles, owner
 * roles, due offsets) into instance items, so later template edits never
 * rewrite a running checklist. `startDate` defaults to today in the
 * organisation timezone; `dueDate` defaults to startDate plus the largest
 * item due offset. R1: the employee must exist; the instance may start
 * while the employee is DRAFT or ACTIVE (a terminated employee never
 * starts a new instance — HR_CHECKLIST_INSTANCE_INVALID_STATE).
 */
export const CreateChecklistInstanceSchema = z.object({
  templateId: UuidSchema,
  employeeId: UuidSchema,
  startDate: IsoDateSchema.optional(),
  dueDate: IsoDateSchema.nullable().optional(),
})
export type CreateChecklistInstanceInput = z.infer<
  typeof CreateChecklistInstanceSchema
>

/**
 * UpdateChecklistInstanceSchema — PATCH body.
 * Only the due date and the notes are editable; status moves only
 * through item completion and the cancel endpoint (R4: completing a
 * checklist never terminates the employee; termination stays the
 * separate permissioned employee action).
 */
export const UpdateChecklistInstanceSchema = z
  .object({
    dueDate: IsoDateSchema.nullable().optional(),
    notes: z
      .string()
      .trim()
      .max(CHECKLIST_INSTANCE_NOTES_MAX_LENGTH)
      .nullable()
      .optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateChecklistInstanceInput = z.infer<
  typeof UpdateChecklistInstanceSchema
>

export const ChecklistInstanceParamSchema = z.object({
  instanceId: UuidSchema,
})
export type ChecklistInstanceParam = z.infer<
  typeof ChecklistInstanceParamSchema
>

export const ChecklistInstanceDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  templateId: UuidSchema,
  employeeId: UuidSchema,
  // Display name ("First Last") resolved server-side; null when the
  // employee row is gone. The web never joins it from a roster page.
  employeeName: z.string().nullable(),
  type: ChecklistTemplateTypeSchema,
  status: ChecklistInstanceStatusSchema,
  startDate: z.string(),
  dueDate: z.string().nullable(),
  notes: z.string().nullable(),
  totalItems: z.number().int().min(0),
  completedItems: z.number().int().min(0),
  skippedItems: z.number().int().min(0),
  completedBy: UuidSchema.nullable(),
  completedAt: z.string().nullable(),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type ChecklistInstanceDto = z.infer<typeof ChecklistInstanceDtoSchema>

export const ChecklistInstanceOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(ONBOARDING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(ONBOARDING_MAX_PAGE_SIZE)
    .default(ONBOARDING_DEFAULT_PAGE_SIZE),
  employeeId: UuidSchema.optional(),
  templateId: UuidSchema.optional(),
  type: ChecklistTemplateTypeSchema.optional(),
  status: ChecklistInstanceStatusSchema.optional(),
})
export type ChecklistInstanceOffsetListQuery = z.infer<
  typeof ChecklistInstanceOffsetListQuerySchema
>

export const ChecklistInstanceOffsetListResponseSchema = z.object({
  items: z.array(ChecklistInstanceDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type ChecklistInstanceOffsetListResponse = z.infer<
  typeof ChecklistInstanceOffsetListResponseSchema
>

/* ---------- checklist instance items (nested) ---------- */

export const CompleteChecklistInstanceItemSchema = z.object({
  note: z
    .string()
    .trim()
    .max(CHECKLIST_ITEM_NOTE_MAX_LENGTH)
    .nullish(),
})
export type CompleteChecklistInstanceItemInput = z.infer<
  typeof CompleteChecklistInstanceItemSchema
>

export const SkipChecklistInstanceItemSchema = z.object({
  note: z
    .string()
    .trim()
    .max(CHECKLIST_ITEM_NOTE_MAX_LENGTH)
    .nullish(),
})
export type SkipChecklistInstanceItemInput = z.infer<
  typeof SkipChecklistInstanceItemSchema
>

export const ReopenChecklistInstanceItemSchema = z.object({})
export type ReopenChecklistInstanceItemInput = z.infer<
  typeof ReopenChecklistInstanceItemSchema
>

export const ChecklistInstanceItemParamSchema = z.object({
  instanceId: UuidSchema,
  itemId: UuidSchema,
})
export type ChecklistInstanceItemParam = z.infer<
  typeof ChecklistInstanceItemParamSchema
>

export const ChecklistInstanceItemDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  instanceId: UuidSchema,
  templateItemId: UuidSchema.nullable(),
  titleEn: z.string(),
  titleAr: z.string(),
  ownerRole: ChecklistItemOwnerRoleSchema,
  assigneeUserId: UuidSchema.nullable(),
  dueDate: z.string().nullable(),
  status: ChecklistInstanceItemStatusSchema,
  completedBy: UuidSchema.nullable(),
  completedAt: z.string().nullable(),
  note: z.string().nullable(),
  sortOrder: z.number().int().min(0),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type ChecklistInstanceItemDto = z.infer<
  typeof ChecklistInstanceItemDtoSchema
>

export const ChecklistInstanceItemOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(ONBOARDING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(ONBOARDING_MAX_PAGE_SIZE)
    .default(ONBOARDING_DEFAULT_PAGE_SIZE),
  status: ChecklistInstanceItemStatusSchema.optional(),
  assigneeUserId: UuidSchema.optional(),
})
export type ChecklistInstanceItemOffsetListQuery = z.infer<
  typeof ChecklistInstanceItemOffsetListQuerySchema
>

export const ChecklistInstanceItemOffsetListResponseSchema = z.object({
  items: z.array(ChecklistInstanceItemDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type ChecklistInstanceItemOffsetListResponse = z.infer<
  typeof ChecklistInstanceItemOffsetListResponseSchema
>

/* ---------- my tasks ---------- */

/**
 * MyChecklistTaskDtoSchema — one row of the "my tasks" page (SPEC §7).
 * An item is mine when I am its assignee, or when its owner role is
 * EMPLOYEE and the instance belongs to me (D-ONB-10).
 */
export const MyChecklistTaskDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  instanceId: UuidSchema,
  templateId: UuidSchema,
  employeeId: UuidSchema,
  templateItemId: UuidSchema.nullable(),
  titleEn: z.string(),
  titleAr: z.string(),
  ownerRole: ChecklistItemOwnerRoleSchema,
  assigneeUserId: UuidSchema.nullable(),
  dueDate: z.string().nullable(),
  status: ChecklistInstanceItemStatusSchema,
  instanceStatus: ChecklistInstanceStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type MyChecklistTaskDto = z.infer<typeof MyChecklistTaskDtoSchema>

export const MyChecklistTasksQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(ONBOARDING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(ONBOARDING_MAX_PAGE_SIZE)
    .default(ONBOARDING_DEFAULT_PAGE_SIZE),
  status: ChecklistInstanceItemStatusSchema.optional(),
})
export type MyChecklistTasksQuery = z.infer<typeof MyChecklistTasksQuerySchema>

export const MyChecklistTasksResponseSchema = z.object({
  items: z.array(MyChecklistTaskDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type MyChecklistTasksResponse = z.infer<
  typeof MyChecklistTasksResponseSchema
>

/* ---------- asset handovers (nested under instances) ---------- */

/**
 * CreateAssetHandoverSchema — POST body (D-ONB-12). `assetId` is a plain
 * uuid soft reference: the extras module (15) does not exist yet, so the
 * row records the handover against the id the caller supplies and
 * resolves against hr_asset when it lands.
 */
export const CreateAssetHandoverSchema = z.object({
  assetId: UuidSchema,
  note: z
    .string()
    .trim()
    .max(ASSET_HANDOVER_NOTE_MAX_LENGTH)
    .nullish(),
})
export type CreateAssetHandoverInput = z.infer<
  typeof CreateAssetHandoverSchema
>

export const CompleteAssetHandoverSchema = z.object({
  note: z
    .string()
    .trim()
    .max(ASSET_HANDOVER_NOTE_MAX_LENGTH)
    .nullish(),
})
export type CompleteAssetHandoverInput = z.infer<
  typeof CompleteAssetHandoverSchema
>

export const AssetHandoverParamSchema = z.object({
  instanceId: UuidSchema,
  handoverId: UuidSchema,
})
export type AssetHandoverParam = z.infer<typeof AssetHandoverParamSchema>

export const AssetHandoverDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  instanceId: UuidSchema,
  assetId: UuidSchema,
  status: AssetHandoverStatusSchema,
  handedBy: UuidSchema.nullable(),
  handedAt: z.string().nullable(),
  note: z.string().nullable(),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type AssetHandoverDto = z.infer<typeof AssetHandoverDtoSchema>

export const AssetHandoverOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(ONBOARDING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(ONBOARDING_MAX_PAGE_SIZE)
    .default(ONBOARDING_MAX_PAGE_SIZE),
  status: AssetHandoverStatusSchema.optional(),
})
export type AssetHandoverOffsetListQuery = z.infer<
  typeof AssetHandoverOffsetListQuerySchema
>

export const AssetHandoverOffsetListResponseSchema = z.object({
  items: z.array(AssetHandoverDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type AssetHandoverOffsetListResponse = z.infer<
  typeof AssetHandoverOffsetListResponseSchema
>

/* ---------- final settlements ---------- */

/**
 * CreateFinalSettlementSchema — POST body (D-ONB-1: lines are proposals,
 * created through the line endpoints after the settlement exists).
 * One DRAFT/REVIEWED/APPROVED settlement per employee at a time; a
 * second create is refused (HR_FINAL_SETTLEMENT_INVALID_STATE).
 */
export const CreateFinalSettlementSchema = z.object({
  employeeId: UuidSchema,
})
export type CreateFinalSettlementInput = z.infer<
  typeof CreateFinalSettlementSchema
>

export const FinalSettlementParamSchema = z.object({
  settlementId: UuidSchema,
})
export type FinalSettlementParam = z.infer<typeof FinalSettlementParamSchema>

/**
 * ReviewFinalSettlementSchema — POST body. Review moves DRAFT → REVIEWED
 * and requires the employee to be TERMINATED (the terminate action is
 * separate; R4). No body fields: the reviewer is the actor.
 */
export const ReviewFinalSettlementSchema = z.object({})
export type ReviewFinalSettlementInput = z.infer<
  typeof ReviewFinalSettlementSchema
>

/**
 * ApproveFinalSettlementSchema — POST body. Approve moves REVIEWED →
 * APPROVED. The approver cannot be the settlement creator (H12).
 * `approvalNote` is required when the unrecovered balance is above zero
 * (R3); the service refuses without it
 * (HR_FINAL_SETTLEMENT_APPROVAL_NOTE_REQUIRED).
 */
export const ApproveFinalSettlementSchema = z.object({
  approvalNote: z
    .string()
    .trim()
    .max(FINAL_SETTLEMENT_APPROVAL_NOTE_MAX_LENGTH)
    .nullish(),
})
export type ApproveFinalSettlementInput = z.infer<
  typeof ApproveFinalSettlementSchema
>

/**
 * PostFinalSettlementSchema — POST body. Post moves APPROVED → POSTED
 * through accounting as a final_settlement event (ACCOUNTING.md §3.6).
 * Until SALARIES_PAYABLE and the event land (D-ONB-2), the endpoint
 * refuses HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE (409).
 */
export const PostFinalSettlementSchema = z.object({})
export type PostFinalSettlementInput = z.infer<
  typeof PostFinalSettlementSchema
>

/**
 * FinalSettlementLineDtoSchema — one settlement line. `amountMinor`
 * and `sourceData` are nullable: without
 * read_sensitive:hr-final-settlement they come back null (H7,
 * D-SEC-5/G1), on the detail DTO's lines and on the standalone
 * line endpoints alike.
 */
export const FinalSettlementLineDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  settlementId: UuidSchema,
  kind: FinalSettlementLineKindSchema,
  sourceType: FinalSettlementLineSourceTypeSchema,
  sourceId: UuidSchema.nullable(),
  sourceData: z.record(z.string(), z.unknown()).nullable(),
  label: z.string(),
  amountMinor: MinorUnitsSchema.nullable(),
  balanceHalfUnits: z.number().int().min(0).nullable(),
  isPayable: z.boolean(),
  note: z.string().nullable(),
  sortOrder: z.number().int().min(0),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type FinalSettlementLineDto = z.infer<
  typeof FinalSettlementLineDtoSchema
>

/**
 * FinalSettlementDtoSchema — detail DTO. Amounts are nullable: without
 * read_sensitive:hr-final-settlement they come back null (H7); the
 * lines array is present only on the detail DTO, never on list rows.
 */
export const FinalSettlementDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  employeeId: UuidSchema,
  // Display name ("First Last") resolved server-side; null when the
  // employee row is gone. The web never joins it from a roster page.
  employeeName: z.string().nullable(),
  status: FinalSettlementStatusSchema,
  approvalNote: z.string().nullable(),
  reviewedBy: UuidSchema.nullable(),
  reviewedAt: z.string().nullable(),
  approvedBy: UuidSchema.nullable(),
  approvedAt: z.string().nullable(),
  postedAt: z.string().nullable(),
  sourceRuleVersions: z.record(z.string(), z.string()).nullable(),
  totalEarningsMinor: MinorUnitsSchema.nullable(),
  totalRecoveriesMinor: MinorUnitsSchema.nullable(),
  netMinor: MinorUnitsSchema.nullable(),
  unrecoveredMinor: MinorUnitsSchema.nullable(),
  lines: z.array(FinalSettlementLineDtoSchema),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type FinalSettlementDto = z.infer<typeof FinalSettlementDtoSchema>

export const FinalSettlementListItemDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  employeeId: UuidSchema,
  // Display name ("First Last") resolved server-side; null when the
  // employee row is gone. The web never joins it from a roster page.
  employeeName: z.string().nullable(),
  status: FinalSettlementStatusSchema,
  approvalNote: z.string().nullable(),
  reviewedBy: UuidSchema.nullable(),
  reviewedAt: z.string().nullable(),
  approvedBy: UuidSchema.nullable(),
  approvedAt: z.string().nullable(),
  postedAt: z.string().nullable(),
  totalEarningsMinor: MinorUnitsSchema.nullable(),
  totalRecoveriesMinor: MinorUnitsSchema.nullable(),
  netMinor: MinorUnitsSchema.nullable(),
  unrecoveredMinor: MinorUnitsSchema.nullable(),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type FinalSettlementListItemDto = z.infer<
  typeof FinalSettlementListItemDtoSchema
>

export const FinalSettlementOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(ONBOARDING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(ONBOARDING_MAX_PAGE_SIZE)
    .default(ONBOARDING_DEFAULT_PAGE_SIZE),
  employeeId: UuidSchema.optional(),
  status: FinalSettlementStatusSchema.optional(),
})
export type FinalSettlementOffsetListQuery = z.infer<
  typeof FinalSettlementOffsetListQuerySchema
>

export const FinalSettlementOffsetListResponseSchema = z.object({
  items: z.array(FinalSettlementListItemDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type FinalSettlementOffsetListResponse = z.infer<
  typeof FinalSettlementOffsetListResponseSchema
>

/* ---------- final settlement lines (nested) ---------- */

/**
 * CreateFinalSettlementLineSchema — POST body (D-ONB-1/3).
 * Sign rule (service-enforced): LEAVE_PAYOUT, SALARY_TO_DATE and
 * OTHER_EARNING are >= 0; LOAN_RECOVERY, ADVANCE_RECOVERY and
 * OTHER_DEDUCTION are <= 0. A leave line proposes the unused balance in
 * days (`balanceHalfUnits`); its money value is reviewer-entered, or the
 * line is marked not payable with a note — never auto-valued (D-ONB-3).
 * A recovery line may not exceed the outstanding balance (D-ONB-4).
 */
export const CreateFinalSettlementLineSchema = z.object({
  kind: FinalSettlementLineKindSchema,
  sourceType: FinalSettlementLineSourceTypeSchema.optional(),
  sourceId: UuidSchema.nullable().optional(),
  sourceData: z.record(z.string(), z.unknown()).nullable().optional(),
  label: z
    .string()
    .trim()
    .min(FINAL_SETTLEMENT_LABEL_MIN_LENGTH)
    .max(FINAL_SETTLEMENT_LABEL_MAX_LENGTH),
  amountMinor: MinorUnitsSchema,
  balanceHalfUnits: z.number().int().min(0).nullable().optional(),
  isPayable: z.boolean().optional(),
  note: z
    .string()
    .trim()
    .max(FINAL_SETTLEMENT_NOTE_MAX_LENGTH)
    .nullish(),
  sortOrder: z.number().int().min(0).optional(),
})
export type CreateFinalSettlementLineInput = z.infer<
  typeof CreateFinalSettlementLineSchema
>

/**
 * UpdateFinalSettlementLineSchema — PATCH body. Lines change only while
 * the settlement is DRAFT.
 */
export const UpdateFinalSettlementLineSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(FINAL_SETTLEMENT_LABEL_MIN_LENGTH)
      .max(FINAL_SETTLEMENT_LABEL_MAX_LENGTH)
      .optional(),
    amountMinor: MinorUnitsSchema.optional(),
    balanceHalfUnits: z.number().int().min(0).nullable().optional(),
    isPayable: z.boolean().optional(),
    note: z
      .string()
      .trim()
      .max(FINAL_SETTLEMENT_NOTE_MAX_LENGTH)
      .nullable()
      .optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateFinalSettlementLineInput = z.infer<
  typeof UpdateFinalSettlementLineSchema
>

export const FinalSettlementLineParamSchema = z.object({
  settlementId: UuidSchema,
  lineId: UuidSchema,
})
export type FinalSettlementLineParam = z.infer<
  typeof FinalSettlementLineParamSchema
>

export const FinalSettlementLineOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(ONBOARDING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(ONBOARDING_MAX_PAGE_SIZE)
    .default(ONBOARDING_DEFAULT_PAGE_SIZE),
  kind: FinalSettlementLineKindSchema.optional(),
})
export type FinalSettlementLineOffsetListQuery = z.infer<
  typeof FinalSettlementLineOffsetListQuerySchema
>

export const FinalSettlementLineOffsetListResponseSchema = z.object({
  items: z.array(FinalSettlementLineDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type FinalSettlementLineOffsetListResponse = z.infer<
  typeof FinalSettlementLineOffsetListResponseSchema
>
