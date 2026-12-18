import { z } from "@avuny/zod"
import {
  LEAVE_ACCRUAL_RULE_REF_MAX_LENGTH,
  LEAVE_ADJUSTMENT_REASON_MAX_LENGTH,
  LEAVE_ADJUSTMENT_REASON_MIN_LENGTH,
  LEAVE_CARRY_OVER_MODES,
  LEAVE_CONTRACT_TYPE_MAX_LENGTH,
  LEAVE_DAYS_MIN,
  LEAVE_DECISION_NOTE_MAX_LENGTH,
  LEAVE_DEFAULT_PAGE,
  LEAVE_DEFAULT_PAGE_SIZE,
  LEAVE_GENDERS,
  LEAVE_HALF_UNITS_MAX,
  LEAVE_IDEMPOTENCY_KEY_MAX_LENGTH,
  LEAVE_LEDGER_ENTRY_TYPES,
  LEAVE_LEDGER_PERIOD_MAX_LENGTH,
  LEAVE_MAX_PAGE_SIZE,
  LEAVE_NAME_MAX_LENGTH,
  LEAVE_NAME_MIN_LENGTH,
  LEAVE_OPTION_DEFAULT_LIMIT,
  LEAVE_OPTION_MAX_LIMIT,
  LEAVE_REASON_MAX_LENGTH,
  LEAVE_REASON_MIN_LENGTH,
  LEAVE_REQUEST_DECISIONS,
  LEAVE_REQUEST_STATUSES,
  LEAVE_SEARCH_MAX_LENGTH,
  LEAVE_TYPE_CODE_MAX_LENGTH,
  LEAVE_TYPE_CODE_MIN_LENGTH,
  LEAVE_TYPE_STATUSES,
} from "./constants.js"

/* ---------- enums & primitives ---------- */

export const LeaveRequestStatusSchema = z.enum(LEAVE_REQUEST_STATUSES)
export const LeaveRequestDecisionSchema = z.enum(LEAVE_REQUEST_DECISIONS)
export const LeaveLedgerEntryTypeSchema = z.enum(LEAVE_LEDGER_ENTRY_TYPES)
export const LeaveTypeStatusSchema = z.enum(LEAVE_TYPE_STATUSES)
export const LeaveCarryOverModeSchema = z.enum(LEAVE_CARRY_OVER_MODES)
export const LeaveGenderSchema = z.enum(LEAVE_GENDERS)

const isIsoDate = (s: string): boolean => {
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

/**
 * Business-day date (YYYY-MM-DD, H3: dates use the organization time
 * zone, never UTC). One shape for every leave date field — never
 * defined twice (employee / attendance precedent).
 */
export const LeaveDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be YYYY-MM-DD" })
  .refine(isIsoDate, { message: "Date must be a valid date" })

const LeaveCodeSchema = (min: number, max: number) =>
  z.string().trim().min(min).max(max)

const LeaveNameSchema = z
  .string()
  .trim()
  .min(LEAVE_NAME_MIN_LENGTH)
  .max(LEAVE_NAME_MAX_LENGTH)

/**
 * Day quantities are integer counts of half-day units (1 = half a
 * day, 2 = one day; LEAVE_HALF_UNITS_PER_DAY). There are no floats
 * anywhere in this module: a half-day request is 1 unit, a full day
 * is 2 units, and the ledger balance is the integer sum of its rows
 * (leave SPEC §4 R1).
 */
const LeaveHalfUnitsSchema = z
  .number()
  .int()
  .min(LEAVE_DAYS_MIN)
  .max(LEAVE_HALF_UNITS_MAX)

/** Signed half-day units for ledger rows (usage / expiry are negative). */
const LeaveSignedHalfUnitsSchema = z
  .number()
  .int()
  .min(-LEAVE_HALF_UNITS_MAX)
  .max(LEAVE_HALF_UNITS_MAX)
  .refine((v) => v !== 0, { message: "Quantity must not be zero" })

const ListQueryBase = {
  page: z.coerce.number().int().min(1).default(LEAVE_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(LEAVE_MAX_PAGE_SIZE)
    .default(LEAVE_DEFAULT_PAGE_SIZE),
  // No `.transform()` here: a transform after `.optional()` makes the
  // key REQUIRED in the inferred output type (employee precedent). Empty
  // strings are normalized downstream: the service passes
  // `query.search || undefined` and the repository treats a falsy
  // search as no filter.
  search: z.string().trim().max(LEAVE_SEARCH_MAX_LENGTH).optional(),
}

const OptionsQueryBase = {
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(LEAVE_OPTION_MAX_LIMIT)
    .default(LEAVE_OPTION_DEFAULT_LIMIT),
  cursor: z.string().optional(),
  search: z.string().trim().max(LEAVE_SEARCH_MAX_LENGTH).optional(),
}

/* ================= leave type ================= */

/**
 * Gender / tenure restriction, stored as data on the leave-type row
 * (leave SPEC §3). All three fields are optional: an absent field
 * means no restriction on that axis. No statutory figure appears
 * here — a restriction value is org data, and statutory leave types
 * are DRAFT-only data (D-HR-8).
 */
export const LeaveTypeRestrictionSchema = z
  .object({
    gender: LeaveGenderSchema.optional(),
    minTenureMonths: z.number().int().min(0).optional(),
    maxTenureMonths: z.number().int().min(0).optional(),
  })
  .refine(
    (v) =>
      v.maxTenureMonths == null ||
      v.minTenureMonths == null ||
      v.maxTenureMonths >= v.minTenureMonths,
    { message: "Max tenure must be on or after min tenure" },
  )
export type LeaveTypeRestriction = z.infer<typeof LeaveTypeRestrictionSchema>

/**
 * CreateLeaveTypeSchema — POST body (leave SPEC §3).
 * The code is client-supplied, unique per organization (duplicate codes
 * are refused with HR_LEAVE_TYPE_CODE_CONFLICT, 409 — org-structure
 * precedent). Initial status is always DRAFT, set by the service,
 * never by the client (D-HR-8: the DB defaults the status to DRAFT). `accrualRuleRef` names the accrual rule row
 * (a free string reference, not the rule itself); `carryOverMode`
 * CARRY_UP_TO_DAYS requires `carryOverMaxHalfUnits`. Test data in
 * tests is labeled TEST — no statutory figure is ever used as truth.
 */
export const CreateLeaveTypeSchema = z
  .object({
    code: LeaveCodeSchema(
      LEAVE_TYPE_CODE_MIN_LENGTH,
      LEAVE_TYPE_CODE_MAX_LENGTH,
    ),
    nameEn: LeaveNameSchema,
    nameAr: LeaveNameSchema,
    paid: z.boolean(),
    requiresAttachment: z.boolean().default(false),
    maxConsecutiveDays: z.number().int().min(1).nullish(),
    accrualRuleRef: z
      .string()
      .trim()
      .max(LEAVE_ACCRUAL_RULE_REF_MAX_LENGTH)
      .nullish(),
    carryOverMode: LeaveCarryOverModeSchema.default("NONE"),
    carryOverMaxHalfUnits: LeaveHalfUnitsSchema.nullish(),
    restriction: LeaveTypeRestrictionSchema.optional(),
  })
  .superRefine((v, ctx) => {
    if (
      v.carryOverMode === "CARRY_UP_TO_DAYS" &&
      v.carryOverMaxHalfUnits == null
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["carryOverMaxHalfUnits"],
        message:
          "CARRY_UP_TO_DAYS requires a carry-over maximum in half-day units",
      })
    }
    if (
      v.carryOverMode !== "CARRY_UP_TO_DAYS" &&
      v.carryOverMaxHalfUnits != null
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["carryOverMaxHalfUnits"],
        message:
          "A carry-over maximum applies only with CARRY_UP_TO_DAYS",
      })
    }
  })
export type CreateLeaveTypeInput = z.infer<typeof CreateLeaveTypeSchema>

/**
 * UpdateLeaveTypeSchema — PATCH body.
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 * The service validates the stored type's carry-over rule after the
 * patch (the schema cannot see the stored values). A sent restriction
 * replaces the stored one.
 */
export const UpdateLeaveTypeSchema = z
  .object({
    code: LeaveCodeSchema(
      LEAVE_TYPE_CODE_MIN_LENGTH,
      LEAVE_TYPE_CODE_MAX_LENGTH,
    ).optional(),
    nameEn: LeaveNameSchema.optional(),
    nameAr: LeaveNameSchema.optional(),
    paid: z.boolean().optional(),
    requiresAttachment: z.boolean().optional(),
    maxConsecutiveDays: z.number().int().min(1).nullable().optional(),
    accrualRuleRef: z
      .string()
      .trim()
      .max(LEAVE_ACCRUAL_RULE_REF_MAX_LENGTH)
      .nullable()
      .optional(),
    carryOverMode: LeaveCarryOverModeSchema.optional(),
    carryOverMaxHalfUnits: LeaveHalfUnitsSchema.nullable().optional(),
    restriction: LeaveTypeRestrictionSchema.nullable().optional(),
    status: LeaveTypeStatusSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateLeaveTypeInput = z.infer<typeof UpdateLeaveTypeSchema>

export const LeaveTypeParamSchema = z.object({
  leaveTypeId: z.string().uuid(),
})
export type LeaveTypeParam = z.infer<typeof LeaveTypeParamSchema>

export const LeaveTypeOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  status: LeaveTypeStatusSchema.optional(),
})
export type LeaveTypeOffsetListQuery = z.infer<
  typeof LeaveTypeOffsetListQuerySchema
>

/** Cursor-paginated `{ id, name }` options for reusable selectors (lead pattern). */
export const LeaveTypeOptionsSchema = z.object({
  ...OptionsQueryBase,
  status: LeaveTypeStatusSchema.optional(),
})
export type LeaveTypeOptionsQuery = z.infer<typeof LeaveTypeOptionsSchema>

export const LeaveTypeOptionCursorSchema = z.object({
  name: z.string(),
  id: z.string().uuid(),
})
export type LeaveTypeOptionCursor = z.infer<typeof LeaveTypeOptionCursorSchema>

export const LeaveTypeDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  code: z
    .string()
    .min(LEAVE_TYPE_CODE_MIN_LENGTH)
    .max(LEAVE_TYPE_CODE_MAX_LENGTH),
  nameEn: z.string(),
  nameAr: z.string(),
  paid: z.boolean(),
  requiresAttachment: z.boolean(),
  maxConsecutiveDays: z.number().int().nullable(),
  accrualRuleRef: z.string().nullable(),
  carryOverMode: LeaveCarryOverModeSchema,
  carryOverMaxHalfUnits: z.number().int().nullable(),
  restriction: LeaveTypeRestrictionSchema.nullable(),
  status: LeaveTypeStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type LeaveTypeDto = z.infer<typeof LeaveTypeDtoSchema>

export const LeaveTypeOffsetListResponseSchema = z.object({
  items: z.array(LeaveTypeDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type LeaveTypeOffsetListResponse = z.infer<
  typeof LeaveTypeOffsetListResponseSchema
>

export const LeaveTypeOptionDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
})
export type LeaveTypeOptionDto = z.infer<typeof LeaveTypeOptionDtoSchema>

/** Soft-delete response: the id of the soft-deleted leave type. */
export const DeleteLeaveTypeResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteLeaveTypeResponse = z.infer<
  typeof DeleteLeaveTypeResponseSchema
>

/* ================= leave policy ================= */

/**
 * CreateLeavePolicySchema — POST body (leave SPEC §3).
 * A policy says which entitlement (in half-day units) applies to a
 * leave type for a grade, branch or contract type, effective-dated.
 * `gradeId` / `branchId` are soft references (plain uuid, no FK —
 * D-EMP-1); `contractType` is a free string, employee precedent
 * (EMPLOYEE_CONTRACT_TYPE_MAX_LENGTH). Null on all three scopes means
 * the policy is the organization default for the type. Overlapping
 * policies for one type and scope are refused with
 * HR_LEAVE_POLICY_OVERLAP, 409 (service rule). Entitlement figures
 * are org data — no statutory figure appears here as truth (D-HR-8).
 */
export const CreateLeavePolicySchema = z
  .object({
    leaveTypeId: z.string().uuid(),
    gradeId: z.string().uuid().nullish(),
    branchId: z.string().uuid().nullish(),
    contractType: z
      .string()
      .trim()
      .max(LEAVE_CONTRACT_TYPE_MAX_LENGTH)
      .nullish(),
    entitlementHalfUnits: LeaveHalfUnitsSchema,
    effectiveFrom: LeaveDateSchema,
    effectiveTo: LeaveDateSchema.nullish(),
  })
  .refine(
    (v) => v.effectiveTo == null || v.effectiveTo >= v.effectiveFrom,
    { message: "Effective to must be on or after effective from" },
  )
export type CreateLeavePolicyInput = z.infer<typeof CreateLeavePolicySchema>

/**
 * UpdateLeavePolicySchema — PATCH body.
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 * The service validates the stored policy's effective range after the
 * patch (the schema cannot see the stored values).
 */
export const UpdateLeavePolicySchema = z
  .object({
    gradeId: z.string().uuid().nullable().optional(),
    branchId: z.string().uuid().nullable().optional(),
    contractType: z
      .string()
      .trim()
      .max(LEAVE_CONTRACT_TYPE_MAX_LENGTH)
      .nullable()
      .optional(),
    entitlementHalfUnits: LeaveHalfUnitsSchema.optional(),
    effectiveFrom: LeaveDateSchema.optional(),
    effectiveTo: LeaveDateSchema.nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateLeavePolicyInput = z.infer<typeof UpdateLeavePolicySchema>

export const LeavePolicyParamSchema = z.object({
  leavePolicyId: z.string().uuid(),
})
export type LeavePolicyParam = z.infer<typeof LeavePolicyParamSchema>

export const LeavePolicyOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  leaveTypeId: z.string().uuid().optional(),
  gradeId: z.string().uuid().optional(),
  branchId: z.string().uuid().optional(),
  effectiveOn: LeaveDateSchema.optional(),
})
export type LeavePolicyOffsetListQuery = z.infer<
  typeof LeavePolicyOffsetListQuerySchema
>

export const LeavePolicyDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  leaveTypeId: z.string().uuid(),
  gradeId: z.string().uuid().nullable(),
  branchId: z.string().uuid().nullable(),
  contractType: z.string().nullable(),
  entitlementHalfUnits: z.number().int(),
  effectiveFrom: LeaveDateSchema,
  effectiveTo: LeaveDateSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type LeavePolicyDto = z.infer<typeof LeavePolicyDtoSchema>

export const LeavePolicyOffsetListResponseSchema = z.object({
  items: z.array(LeavePolicyDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type LeavePolicyOffsetListResponse = z.infer<
  typeof LeavePolicyOffsetListResponseSchema
>

/** Soft-delete response: the id of the soft-deleted leave policy. */
export const DeleteLeavePolicyResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteLeavePolicyResponse = z.infer<
  typeof DeleteLeavePolicyResponseSchema
>

/* ================= leave ledger ================= */

/**
 * CreateLeaveLedgerAdjustmentSchema — POST .../adjust body (leave
 * SPEC §3, §4 R1). Adjustments are new append-only rows with a reason;
 * the balance is never edited directly. `quantityHalfUnits` is signed
 * (positive adds days, negative removes them) and must not be zero.
 * `idempotencyKey` is the accrual job's key (SPEC §4 R6): a re-run of
 * the job with the same key produces no duplicate row and is refused
 * with HR_LEAVE_LEDGER_ACCRUAL_DUPLICATE, 409.
 */
export const CreateLeaveLedgerAdjustmentSchema = z.object({
  employeeId: z.string().uuid(),
  leaveTypeId: z.string().uuid(),
  entryType: z.enum(["ACCRUAL", "ADJUSTMENT", "CARRY_OVER"]),
  quantityHalfUnits: LeaveSignedHalfUnitsSchema,
  reason: z
    .string()
    .trim()
    .min(LEAVE_ADJUSTMENT_REASON_MIN_LENGTH)
    .max(LEAVE_ADJUSTMENT_REASON_MAX_LENGTH),
  effectiveDate: LeaveDateSchema,
  idempotencyKey: z
    .string()
    .trim()
    .max(LEAVE_IDEMPOTENCY_KEY_MAX_LENGTH)
    .nullish(),
})
export type CreateLeaveLedgerAdjustmentInput = z.infer<
  typeof CreateLeaveLedgerAdjustmentSchema
>

/**
 * AdjustLeaveLedgerSchema — the adjust endpoint's body. It is the same
 * shape as CreateLeaveLedgerAdjustmentSchema: an adjustment is a new
 * append-only ledger row (ACCRUAL, ADJUSTMENT or CARRY_OVER) with a
 * signed quantity in half-day units and a reason. The service writes
 * `entryType` as the row kind; USAGE / EXPIRY rows are written by the
 * service, never by the client.
 */
export const AdjustLeaveLedgerSchema = CreateLeaveLedgerAdjustmentSchema
export type AdjustLeaveLedgerInput = CreateLeaveLedgerAdjustmentInput

export const LeaveLedgerParamSchema = z.object({
  ledgerEntryId: z.string().uuid(),
})
export type LeaveLedgerParam = z.infer<typeof LeaveLedgerParamSchema>

export const LeaveLedgerOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  employeeId: z.string().uuid().optional(),
  leaveTypeId: z.string().uuid().optional(),
  entryType: LeaveLedgerEntryTypeSchema.optional(),
  effectiveFrom: LeaveDateSchema.optional(),
  effectiveTo: LeaveDateSchema.optional(),
})
export type LeaveLedgerOffsetListQuery = z.infer<
  typeof LeaveLedgerOffsetListQuerySchema
>

export const LeaveLedgerEntryDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  employeeId: z.string().uuid(),
  leaveTypeId: z.string().uuid(),
  leaveRequestId: z.string().uuid().nullable(),
  entryType: LeaveLedgerEntryTypeSchema,
  quantityHalfUnits: z.number().int(),
  reason: z.string(),
  effectiveDate: LeaveDateSchema,
  period: z.string().max(LEAVE_LEDGER_PERIOD_MAX_LENGTH).nullable(),
  idempotencyKey: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type LeaveLedgerEntryDto = z.infer<typeof LeaveLedgerEntryDtoSchema>

/** Adjust response: the new row plus the derived balance afterwards. */
export const AdjustLeaveLedgerResponseSchema = z.object({
  entry: LeaveLedgerEntryDtoSchema,
  balanceHalfUnits: z.number().int(),
})
export type AdjustLeaveLedgerResponse = z.infer<
  typeof AdjustLeaveLedgerResponseSchema
>

export const LeaveLedgerOffsetListResponseSchema = z.object({
  items: z.array(LeaveLedgerEntryDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type LeaveLedgerOffsetListResponse = z.infer<
  typeof LeaveLedgerOffsetListResponseSchema
>

/**
 * LeaveBalanceDtoSchema — the derived balance for one employee and
 * leave type (leave SPEC §4 R1, AC1). The balance is the sum of the
 * ledger rows, computed by the service at read time; it is never a
 * stored editable number. All quantities are half-day units.
 */
export const LeaveBalanceDtoSchema = z.object({
  employeeId: z.string().uuid(),
  leaveTypeId: z.string().uuid(),
  balanceHalfUnits: z.number().int(),
  accruedHalfUnits: z.number().int(),
  usedHalfUnits: z.number().int(),
  asOfDate: LeaveDateSchema,
})
export type LeaveBalanceDto = z.infer<typeof LeaveBalanceDtoSchema>

export const LeaveBalanceQuerySchema = z.object({
  employeeId: z.string().uuid(),
  leaveTypeId: z.string().uuid(),
  asOfDate: LeaveDateSchema.optional(),
})
export type LeaveBalanceQuery = z.infer<typeof LeaveBalanceQuerySchema>

/** Offset list of derived balances: one row per ACTIVE leave type. */
export const LeaveBalanceOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  employeeId: z.string().uuid(),
  leaveTypeId: z.string().uuid().optional(),
})
export type LeaveBalanceOffsetListQuery = z.infer<
  typeof LeaveBalanceOffsetListQuerySchema
>

export const LeaveBalanceOffsetListResponseSchema = z.object({
  items: z.array(LeaveBalanceDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type LeaveBalanceOffsetListResponse = z.infer<
  typeof LeaveBalanceOffsetListResponseSchema
>

/**
 * RunLeaveAccrualSchema — POST .../leave-accrual/run body (leave
 * SPEC §4 R6). The period is a YYYY-MM string; a malformed period is
 * refused with HR_LEAVE_ACCRUAL_INVALID_PERIOD, 422 (service rule —
 * the schema accepts the string so the service can answer with the
 * domain code). `employeeIds` bounds the run to those employees;
 * `limit` bounds one run (H10, at most 500 employees).
 */
export const RunLeaveAccrualSchema = z.object({
  period: z.string(),
  employeeIds: z.array(z.string().uuid()).max(500).optional(),
  limit: z.number().int().min(1).max(500).default(100),
})
export type RunLeaveAccrualInput = z.infer<typeof RunLeaveAccrualSchema>

/**
 * Why the accrual run produced no row for an employee (#1571).
 *
 * v1 has no monthly accrual rate in the contracts or DB surface, so a
 * matched employee is reported as `NO_ACCRUAL_RATE_CONFIGURED` instead of
 * being folded into a bare `skipped` count that says nothing about why.
 */
export const RunLeaveAccrualReasonSchema = z.enum([
  "NO_ACCRUAL_RATE_CONFIGURED",
  "ALREADY_ACCRUED",
  "NO_MATCHING_POLICY",
  "POLICY_SCOPE_UNSUPPORTED",
  "EMPLOYEE_NOT_FOUND",
])
export type RunLeaveAccrualReason = z.infer<
  typeof RunLeaveAccrualReasonSchema
>

export const RunLeaveAccrualResponseSchema = z.object({
  period: z.string(),
  /** Employees this run considered. */
  processed: z.number().int(),
  /** Accrual rows created. Always 0 in v1: no rate source exists yet. */
  created: z.number().int(),
  /**
   * Employees that produced no accrual row. Counted per employee, never
   * per policy, so it can never exceed `processed`.
   */
  skipped: z.number().int(),
  /**
   * Per-employee tally of why no row was created, largest count first. An
   * empty array means every considered employee accrued.
   */
  reasons: z.array(
    z.object({
      reason: RunLeaveAccrualReasonSchema,
      count: z.number().int(),
    })
  ),
})
export type RunLeaveAccrualResponse = z.infer<
  typeof RunLeaveAccrualResponseSchema
>

/* ================= leave request ================= */

/**
 * PreviewLeaveDayCountSchema — POST .../leave/day-count-preview body.
 * A read-only computation for the request form: the server counts the
 * working days in the range with the shared holiday / weekly-off
 * function (attendance R6) and returns the count in integer half-day
 * units plus the counted dates. No row is written and no module gate
 * applies; the route requires the `read` permission on
 * hr_leave_request. Half-day flags follow the create-request rules
 * (single-day requests only; not both flags on one day).
 */
export const PreviewLeaveDayCountSchema = z
  .object({
    employeeId: z.string().uuid(),
    leaveTypeId: z.string().uuid(),
    startDate: LeaveDateSchema,
    endDate: LeaveDateSchema,
    startHalfDay: z.boolean().default(false),
    endHalfDay: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.endDate < v.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "End date must be on or after start date",
      })
    }
    if (v.startDate !== v.endDate && (v.startHalfDay || v.endHalfDay)) {
      ctx.addIssue({
        code: "custom",
        path: ["startHalfDay"],
        message: "Half-day flags apply only to a single-day request",
      })
    }
    if (v.startHalfDay && v.endHalfDay && v.startDate === v.endDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endHalfDay"],
        message: "A single day cannot be two half days",
      })
    }
  })
export type PreviewLeaveDayCountInput = z.infer<
  typeof PreviewLeaveDayCountSchema
>

export const PreviewLeaveDayCountResponseSchema = z.object({
  daysHalfUnits: z.number().int().min(0),
  workingDates: z.array(LeaveDateSchema),
})
export type PreviewLeaveDayCountResponse = z.infer<
  typeof PreviewLeaveDayCountResponseSchema
>

/**
 * CreateLeaveRequestSchema — POST body (leave SPEC §3, §4 R2–R4).
 * `employeeId` / `leaveTypeId` are soft references (plain uuid, no FK
 * — D-EMP-1): the employee and the type must exist in this
 * organization. Days are counted with the shared holiday and
 * weekly-off function (attendance R6) and stored by the service as
 * `daysHalfUnits` (integer half-day units); the client never sends a
 * day count. Half-day flags apply to the start / end day only: a
 * half-day flag on a multi-day request is refused with
 * HR_LEAVE_REQUEST_INVALID_HALF_DAY, 422 (service rule). An end date
 * before the start date is refused with
 * HR_LEAVE_REQUEST_INVALID_DATE_RANGE, 422. Overlapping approved
 * requests for one employee are refused with
 * HR_LEAVE_REQUEST_OVERLAP, 409, and a request that exceeds the
 * derived balance is refused with
 * HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE, 409 (service rules). New
 * requests start DRAFT, set by the service, never by the client.
 */
export const CreateLeaveRequestSchema = z
  .object({
    employeeId: z.string().uuid(),
    leaveTypeId: z.string().uuid(),
    startDate: LeaveDateSchema,
    endDate: LeaveDateSchema,
    startHalfDay: z.boolean().default(false),
    endHalfDay: z.boolean().default(false),
    reason: z
      .string()
      .trim()
      .min(LEAVE_REASON_MIN_LENGTH)
      .max(LEAVE_REASON_MAX_LENGTH),
  })
  .superRefine((v, ctx) => {
    if (v.endDate < v.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "End date must be on or after start date",
      })
    }
    if (
      v.startDate !== v.endDate &&
      (v.startHalfDay || v.endHalfDay)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["startHalfDay"],
        message: "Half-day flags apply only to a single-day request",
      })
    }
    if (v.startHalfDay && v.endHalfDay && v.startDate === v.endDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endHalfDay"],
        message: "A single day cannot be two half days",
      })
    }
  })
export type CreateLeaveRequestInput = z.infer<typeof CreateLeaveRequestSchema>

/**
 * UpdateLeaveRequestSchema — PATCH body. Only DRAFT requests can be
 * edited (service rule, HR_LEAVE_REQUEST_INVALID_STATE); submitting a
 * DRAFT moves it to PENDING through the submit endpoint, not through
 * this patch. Scalars: omitted = unchanged · null = clear (nullable
 * fields only) · value = set. The service revalidates the date range
 * and half-day flags against the stored dates after the patch (the
 * schema cannot see the stored values).
 */
export const UpdateLeaveRequestSchema = z
  .object({
    leaveTypeId: z.string().uuid().optional(),
    startDate: LeaveDateSchema.optional(),
    endDate: LeaveDateSchema.optional(),
    startHalfDay: z.boolean().optional(),
    endHalfDay: z.boolean().optional(),
    reason: z
      .string()
      .trim()
      .min(LEAVE_REASON_MIN_LENGTH)
      .max(LEAVE_REASON_MAX_LENGTH)
      .optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateLeaveRequestInput = z.infer<typeof UpdateLeaveRequestSchema>

/**
 * DecideLeaveRequestSchema — POST .../decide body (SPEC §4 R4,
 * D-HR-7: manager then optional HR in v1). Approving moves the
 * request to APPROVED (event `hr_leave_request.approved`) and writes
 * the USAGE ledger row; rejecting moves it to REJECTED. A decided
 * request cannot be decided again
 * (HR_LEAVE_REQUEST_ALREADY_DECIDED, 409), and an approver cannot
 * approve their own request (HR_LEAVE_REQUEST_SELF_APPROVAL, 403).
 */
export const DecideLeaveRequestSchema = z.object({
  decision: LeaveRequestDecisionSchema,
  note: z
    .string()
    .trim()
    .max(LEAVE_DECISION_NOTE_MAX_LENGTH)
    .nullish(),
})
export type DecideLeaveRequestInput = z.infer<typeof DecideLeaveRequestSchema>

/** CancelLeaveRequestSchema — POST .../cancel body. Only a DRAFT or PENDING request can be cancelled. */
export const CancelLeaveRequestSchema = z.object({
  note: z
    .string()
    .trim()
    .max(LEAVE_DECISION_NOTE_MAX_LENGTH)
    .nullish(),
})
export type CancelLeaveRequestInput = z.infer<typeof CancelLeaveRequestSchema>

export const LeaveRequestParamSchema = z.object({
  leaveRequestId: z.string().uuid(),
})
export type LeaveRequestParam = z.infer<typeof LeaveRequestParamSchema>

export const LeaveRequestOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  employeeId: z.string().uuid().optional(),
  leaveTypeId: z.string().uuid().optional(),
  status: LeaveRequestStatusSchema.optional(),
  startDateFrom: LeaveDateSchema.optional(),
  startDateTo: LeaveDateSchema.optional(),
})
export type LeaveRequestOffsetListQuery = z.infer<
  typeof LeaveRequestOffsetListQuerySchema
>

/**
 * LeaveRequestDtoSchema — the stored request (leave SPEC §3).
 * `daysHalfUnits` is computed by the service at creation from the
 * date range with the shared holiday / weekly-off function (R2, R5:
 * approved leave marks attendance as excused leave for those dates
 * without editing attendance records). `approvers` is the manager
 * chain (module 01) in order; `currentApproverId` is the approver the
 * request is waiting on, null once decided. `requestedBy` is the
 * caller, set by the service, never by the client.
 */
export const LeaveRequestDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  employeeId: z.string().uuid(),
  leaveTypeId: z.string().uuid(),
  startDate: LeaveDateSchema,
  endDate: LeaveDateSchema,
  startHalfDay: z.boolean(),
  endHalfDay: z.boolean(),
  daysHalfUnits: z.number().int().min(1),
  status: LeaveRequestStatusSchema,
  requestedBy: z.string().uuid(),
  approvers: z.array(z.string().uuid()),
  currentApproverId: z.string().uuid().nullable(),
  decidedBy: z.string().uuid().nullable(),
  decidedAt: z.string().datetime().nullable(),
  decisionNote: z.string().nullable(),
  reason: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type LeaveRequestDto = z.infer<typeof LeaveRequestDtoSchema>

export const LeaveRequestOffsetListResponseSchema = z.object({
  items: z.array(LeaveRequestDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type LeaveRequestOffsetListResponse = z.infer<
  typeof LeaveRequestOffsetListResponseSchema
>

/**
 * Decide / cancel response: the request in its new state, plus the
 * working dates the decision excuses (empty when rejected — a
 * rejection excuses nothing; APPROVED lists the counted dates).
 */
export const DecideLeaveRequestResponseSchema = z.object({
  request: LeaveRequestDtoSchema,
  excusedDates: z.array(LeaveDateSchema),
})
export type DecideLeaveRequestResponse = z.infer<
  typeof DecideLeaveRequestResponseSchema
>
