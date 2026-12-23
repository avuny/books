import { z } from "@avuny/zod"
import { AccountMappingKeySchema } from "../accounting/schemas.js"
import {
  EXPENSE_ADVANCE_STATUSES,
  EXPENSE_AMOUNT_MINOR_REGEX,
  EXPENSE_CATEGORY_CODE_MAX_LENGTH,
  EXPENSE_CATEGORY_CODE_MIN_LENGTH,
  EXPENSE_CATEGORY_STATUSES,
  EXPENSE_CLAIM_DECISIONS,
  EXPENSE_CLAIM_LINES_MAX,
  EXPENSE_CLAIM_LINES_MIN,
  EXPENSE_CLAIM_STATUSES,
  EXPENSE_CURRENCY_REGEX,
  EXPENSE_DECISION_NOTE_MAX_LENGTH,
  EXPENSE_DEFAULT_PAGE,
  EXPENSE_DEFAULT_PAGE_SIZE,
  EXPENSE_DESCRIPTION_MAX_LENGTH,
  EXPENSE_DESCRIPTION_MIN_LENGTH,
  EXPENSE_LOAN_INSTALLMENT_STATUSES,
  EXPENSE_LOAN_INSTALLMENTS_MAX,
  EXPENSE_LOAN_INSTALLMENTS_MIN,
  EXPENSE_LOAN_STATUSES,
  EXPENSE_MAX_PAGE_SIZE,
  EXPENSE_NAME_MAX_LENGTH,
  EXPENSE_NAME_MIN_LENGTH,
  EXPENSE_NOTE_MAX_LENGTH,
  EXPENSE_NOTE_MIN_LENGTH,
  EXPENSE_OPTION_DEFAULT_LIMIT,
  EXPENSE_OPTION_MAX_LIMIT,
  EXPENSE_PAYOUT_METHODS,
  EXPENSE_PURPOSE_MAX_LENGTH,
  EXPENSE_PURPOSE_MIN_LENGTH,
  EXPENSE_REIMBURSEMENT_METHODS,
  EXPENSE_SEARCH_MAX_LENGTH,
} from "./constants.js"

/* ---------- enums & primitives ---------- */

export const ExpenseClaimStatusSchema = z.enum(EXPENSE_CLAIM_STATUSES)
export const ExpenseClaimDecisionSchema = z.enum(EXPENSE_CLAIM_DECISIONS)
export const ExpenseAdvanceStatusSchema = z.enum(EXPENSE_ADVANCE_STATUSES)
export const ExpenseLoanStatusSchema = z.enum(EXPENSE_LOAN_STATUSES)
export const ExpenseLoanInstallmentStatusSchema = z.enum(
  EXPENSE_LOAN_INSTALLMENT_STATUSES
)
export const ExpenseCategoryStatusSchema = z.enum(EXPENSE_CATEGORY_STATUSES)
export const ExpenseReimbursementMethodSchema = z.enum(
  EXPENSE_REIMBURSEMENT_METHODS
)
export const ExpensePayoutMethodSchema = z.enum(EXPENSE_PAYOUT_METHODS)

const isIsoDate = (s: string): boolean => {
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

/**
 * Business-day date (YYYY-MM-DD, H3: dates use the organization time
 * zone, never UTC). One shape for every expenses date field — never
 * defined twice (leave precedent).
 */
export const ExpenseDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be YYYY-MM-DD" })
  .refine(isIsoDate, { message: "Date must be a valid date" })

/**
 * Money is integer minor units in the organization currency only
 * (H2, expenses SPEC §4 R1): a string of 1–15 digits, never a float,
 * never a foreign currency. The DB stores it as bigint; the mapper
 * converts bigint to this string (and back) exactly — no rounding,
 * no `Number()` on the wire. `positive` variants refuse zero.
 */
export const ExpenseAmountMinorSchema = z
  .string()
  .trim()
  .regex(EXPENSE_AMOUNT_MINOR_REGEX, {
    message: "Amount must be a whole number of minor units",
  })
export const ExpensePositiveAmountMinorSchema = ExpenseAmountMinorSchema.refine(
  (v) => BigInt(v) > 0n,
  { message: "Amount must be greater than zero" }
)
/** A stored amount that may be zero (settled / outstanding balances). */
export const ExpenseNonNegativeAmountMinorSchema = ExpenseAmountMinorSchema

/** ISO-4217 code of the organization currency (H2: one currency, no FX in v1). */
export const ExpenseCurrencySchema = z
  .string()
  .trim()
  .regex(EXPENSE_CURRENCY_REGEX, {
    message: "Currency must be a three-letter code",
  })

const ExpenseCodeSchema = (min: number, max: number) =>
  z.string().trim().min(min).max(max)

const ExpenseNameSchema = z
  .string()
  .trim()
  .min(EXPENSE_NAME_MIN_LENGTH)
  .max(EXPENSE_NAME_MAX_LENGTH)

const ListQueryBase = {
  page: z.coerce.number().int().min(1).default(EXPENSE_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(EXPENSE_MAX_PAGE_SIZE)
    .default(EXPENSE_DEFAULT_PAGE_SIZE),
  // No `.transform()` here: a transform after `.optional()` makes the
  // key REQUIRED in the inferred output type (employee precedent). Empty
  // strings are normalized downstream: the service passes
  // `query.search || undefined` and the repository treats a falsy
  // search as no filter.
  search: z.string().trim().max(EXPENSE_SEARCH_MAX_LENGTH).optional(),
}

const OptionsQueryBase = {
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(EXPENSE_OPTION_MAX_LIMIT)
    .default(EXPENSE_OPTION_DEFAULT_LIMIT),
  cursor: z.string().optional(),
  search: z.string().trim().max(EXPENSE_SEARCH_MAX_LENGTH).optional(),
}

/* ================= expense category ================= */

/**
 * CreateExpenseCategorySchema — POST body (expenses SPEC §3, D-HR-15).
 * Categories are seeded empty and set by the organization; the code
 * is client-supplied, unique per organization (duplicate codes are
 * refused with HR_EXPENSE_CATEGORY_CODE_CONFLICT, 409 —
 * org-structure precedent). `expenseMappingKey` names the accounting
 * mapping key the category's claims post to; null means the
 * GENERAL_EXPENSES default (ACCOUNTING.md §3.4). `approvalThresholdMinor`
 * is the amount above which extra approval is required (SPEC §4 R2:
 * thresholds are data, never code). `requiresReceipt` is the
 * leave-precedent boolean flag: the receipt itself lives in the
 * attachments module, never in HR tables. Initial status is always
 * DRAFT, set by the service, never by the client (D-HR-8).
 */
export const CreateExpenseCategorySchema = z.object({
  code: ExpenseCodeSchema(
    EXPENSE_CATEGORY_CODE_MIN_LENGTH,
    EXPENSE_CATEGORY_CODE_MAX_LENGTH
  ),
  nameEn: ExpenseNameSchema,
  nameAr: ExpenseNameSchema,
  descriptionEn: z
    .string()
    .trim()
    .max(EXPENSE_DESCRIPTION_MAX_LENGTH)
    .nullish(),
  descriptionAr: z
    .string()
    .trim()
    .max(EXPENSE_DESCRIPTION_MAX_LENGTH)
    .nullish(),
  expenseMappingKey: AccountMappingKeySchema.nullish(),
  requiresReceipt: z.boolean().default(false),
  approvalThresholdMinor: ExpensePositiveAmountMinorSchema.nullish(),
})
export type CreateExpenseCategoryInput = z.infer<
  typeof CreateExpenseCategorySchema
>

/**
 * UpdateExpenseCategorySchema — PATCH body.
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 * A sent `expenseMappingKey` replaces the stored one; null restores
 * the GENERAL_EXPENSES default.
 */
export const UpdateExpenseCategorySchema = z
  .object({
    code: ExpenseCodeSchema(
      EXPENSE_CATEGORY_CODE_MIN_LENGTH,
      EXPENSE_CATEGORY_CODE_MAX_LENGTH
    ).optional(),
    nameEn: ExpenseNameSchema.optional(),
    nameAr: ExpenseNameSchema.optional(),
    descriptionEn: z
      .string()
      .trim()
      .max(EXPENSE_DESCRIPTION_MAX_LENGTH)
      .nullable()
      .optional(),
    descriptionAr: z
      .string()
      .trim()
      .max(EXPENSE_DESCRIPTION_MAX_LENGTH)
      .nullable()
      .optional(),
    expenseMappingKey: AccountMappingKeySchema.nullable().optional(),
    requiresReceipt: z.boolean().optional(),
    approvalThresholdMinor:
      ExpensePositiveAmountMinorSchema.nullable().optional(),
    status: ExpenseCategoryStatusSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateExpenseCategoryInput = z.infer<
  typeof UpdateExpenseCategorySchema
>

export const ExpenseCategoryParamSchema = z.object({
  expenseCategoryId: z.string().uuid(),
})
export type ExpenseCategoryParam = z.infer<typeof ExpenseCategoryParamSchema>

export const ExpenseCategoryOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  status: ExpenseCategoryStatusSchema.optional(),
})
export type ExpenseCategoryOffsetListQuery = z.infer<
  typeof ExpenseCategoryOffsetListQuerySchema
>

/** Cursor-paginated `{ id, name }` options for reusable selectors (leave pattern). */
export const ExpenseCategoryOptionsSchema = z.object({
  ...OptionsQueryBase,
  status: ExpenseCategoryStatusSchema.optional(),
})
export type ExpenseCategoryOptionsQuery = z.infer<
  typeof ExpenseCategoryOptionsSchema
>

export const ExpenseCategoryOptionCursorSchema = z.object({
  name: z.string(),
  id: z.string().uuid(),
})
export type ExpenseCategoryOptionCursor = z.infer<
  typeof ExpenseCategoryOptionCursorSchema
>

/**
 * Settlement-source picker (#2049): a loan has no `name` or `code` column, so
 * the option label is composed (employee, principal, first due date) and the
 * keyset pages newest-first on `(created_at, id)` — the same order the loans
 * list already uses.
 */
export const ExpenseLoanOptionsSchema = z.object({
  ...OptionsQueryBase,
  status: ExpenseLoanStatusSchema.optional(),
})
export type ExpenseLoanOptionsQuery = z.infer<typeof ExpenseLoanOptionsSchema>

export const ExpenseLoanOptionCursorSchema = z.object({
  createdAt: z.string(),
  id: z.string().uuid(),
})
export type ExpenseLoanOptionCursor = z.infer<
  typeof ExpenseLoanOptionCursorSchema
>

/** Same shape as the loan picker, for ADVANCE settlement sources (#2049). */
export const ExpenseAdvanceOptionsSchema = z.object({
  ...OptionsQueryBase,
  status: ExpenseAdvanceStatusSchema.optional(),
})
export type ExpenseAdvanceOptionsQuery = z.infer<
  typeof ExpenseAdvanceOptionsSchema
>

export const ExpenseAdvanceOptionCursorSchema = z.object({
  createdAt: z.string(),
  id: z.string().uuid(),
})
export type ExpenseAdvanceOptionCursor = z.infer<
  typeof ExpenseAdvanceOptionCursorSchema
>

export const ExpenseCategoryDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  code: z
    .string()
    .min(EXPENSE_CATEGORY_CODE_MIN_LENGTH)
    .max(EXPENSE_CATEGORY_CODE_MAX_LENGTH),
  nameEn: z.string(),
  nameAr: z.string(),
  descriptionEn: z.string().nullable(),
  descriptionAr: z.string().nullable(),
  expenseMappingKey: AccountMappingKeySchema.nullable(),
  requiresReceipt: z.boolean(),
  approvalThresholdMinor: ExpenseAmountMinorSchema.nullable(),
  status: ExpenseCategoryStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type ExpenseCategoryDto = z.infer<typeof ExpenseCategoryDtoSchema>

export const ExpenseCategoryOffsetListResponseSchema = z.object({
  items: z.array(ExpenseCategoryDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type ExpenseCategoryOffsetListResponse = z.infer<
  typeof ExpenseCategoryOffsetListResponseSchema
>

export const ExpenseCategoryOptionDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
})
export type ExpenseCategoryOptionDto = z.infer<
  typeof ExpenseCategoryOptionDtoSchema
>

/** Soft-delete response: the id of the soft-deleted expense category. */
export const DeleteExpenseCategoryResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteExpenseCategoryResponse = z.infer<
  typeof DeleteExpenseCategoryResponseSchema
>

/* ================= expense claim line ================= */

/**
 * ExpenseClaimLineInputSchema — one receipt line inside a claim
 * (expenses SPEC §3). `categoryId` is a soft reference (plain uuid,
 * no FK — D-EMP-1): the category must exist in this organization.
 * The receipt itself is an attachment row pointing at the claim
 * (`target_type = "hr_expense_claim"` + `target_id = claim id`); no
 * file bytes and no attachment id live in HR tables.
 */
export const ExpenseClaimLineInputSchema = z.object({
  categoryId: z.string().uuid(),
  expenseDate: ExpenseDateSchema,
  description: z
    .string()
    .trim()
    .min(EXPENSE_DESCRIPTION_MIN_LENGTH)
    .max(EXPENSE_DESCRIPTION_MAX_LENGTH),
  amountMinor: ExpensePositiveAmountMinorSchema,
})
export type ExpenseClaimLineInput = z.infer<typeof ExpenseClaimLineInputSchema>

export const ExpenseClaimLineDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  claimId: z.string().uuid(),
  categoryId: z.string().uuid(),
  expenseDate: ExpenseDateSchema,
  description: z.string(),
  amountMinor: ExpenseAmountMinorSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type ExpenseClaimLineDto = z.infer<typeof ExpenseClaimLineDtoSchema>

/* ================= expense claim ================= */

/**
 * CreateExpenseClaimSchema — POST body (expenses SPEC §3, §4 R1–R2).
 * `employeeId` is a soft reference (plain uuid, no FK — D-EMP-1):
 * the employee must exist in this organization. The claim total is
 * the sum of its lines, computed by the service — the client never
 * sends a total. A claim needs at least one line
 * (HR_EXPENSE_CLAIM_NO_LINES, 422); a line with a zero or negative
 * amount is refused with HR_EXPENSE_CLAIM_INVALID_AMOUNT, 422; a
 * line naming a missing category is refused with
 * HR_EXPENSE_CLAIM_CATEGORY_NOT_FOUND, 404. New claims start DRAFT,
 * set by the service, never by the client.
 */
export const CreateExpenseClaimSchema = z.object({
  employeeId: z.string().uuid(),
  currency: ExpenseCurrencySchema,
  lines: z
    .array(ExpenseClaimLineInputSchema)
    .min(EXPENSE_CLAIM_LINES_MIN)
    .max(EXPENSE_CLAIM_LINES_MAX),
  note: z
    .string()
    .trim()
    .min(EXPENSE_NOTE_MIN_LENGTH)
    .max(EXPENSE_NOTE_MAX_LENGTH)
    .nullish(),
})
export type CreateExpenseClaimInput = z.infer<typeof CreateExpenseClaimSchema>

/**
 * UpdateExpenseClaimSchema — PATCH body. Only DRAFT claims can be
 * edited (service rule, HR_EXPENSE_CLAIM_INVALID_STATE); submitting
 * a DRAFT moves it to SUBMITTED through the submit endpoint, not
 * through this patch. A sent `lines` array REPLACES the stored lines
 * (house rule: a sent array replaces the stored set). Scalars:
 * omitted = unchanged · null = clear (nullable fields only) · value = set.
 */
export const UpdateExpenseClaimSchema = z
  .object({
    currency: ExpenseCurrencySchema.optional(),
    lines: z
      .array(ExpenseClaimLineInputSchema)
      .min(EXPENSE_CLAIM_LINES_MIN)
      .max(EXPENSE_CLAIM_LINES_MAX)
      .optional(),
    note: z
      .string()
      .trim()
      .min(EXPENSE_NOTE_MIN_LENGTH)
      .max(EXPENSE_NOTE_MAX_LENGTH)
      .nullable()
      .optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateExpenseClaimInput = z.infer<typeof UpdateExpenseClaimSchema>

/**
 * DecideExpenseClaimSchema — POST .../decide body (SPEC §4 R2, H12).
 * Approving moves the claim to APPROVED (event
 * `hr_expense_claim.approved`) and posts `expense_claim_approved`
 * (Dr expense account of the category, Cr EXPENSE_CLAIMS_PAYABLE);
 * rejecting moves it to REJECTED (logs `hr_expense_claim.updated`,
 * leave D-LVE-8 precedent). A decided claim cannot be decided again
 * (HR_EXPENSE_CLAIM_ALREADY_DECIDED, 409), and an approver cannot
 * approve their own claim (HR_EXPENSE_CLAIM_SELF_APPROVAL, 403).
 */
export const DecideExpenseClaimSchema = z.object({
  decision: ExpenseClaimDecisionSchema,
  note: z.string().trim().max(EXPENSE_DECISION_NOTE_MAX_LENGTH).nullish(),
})
export type DecideExpenseClaimInput = z.infer<typeof DecideExpenseClaimSchema>

/** CancelExpenseClaimSchema — POST .../cancel body. Only a DRAFT or SUBMITTED claim can be cancelled. */
export const CancelExpenseClaimSchema = z.object({
  note: z.string().trim().max(EXPENSE_DECISION_NOTE_MAX_LENGTH).nullish(),
})
export type CancelExpenseClaimInput = z.infer<typeof CancelExpenseClaimSchema>

/**
 * ExpenseClaimDtoSchema — the stored claim (expenses SPEC §3).
 * `totalAmountMinor` is the sum of the claim's lines, computed by
 * the service at write time (leave `days_computed` precedent); it is
 * never sent by the client and never edited directly. `lines` are
 * embedded in the DTO so one read shows the whole claim.
 * `requestedBy` is the caller, set by the service, never by the
 * client. `reimbursedAt` / `reimbursementMethod` are null until the
 * claim is REIMBURSED.
 */
export const ExpenseClaimDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  employeeId: z.string().uuid(),
  currency: ExpenseCurrencySchema,
  totalAmountMinor: ExpenseAmountMinorSchema,
  status: ExpenseClaimStatusSchema,
  lines: z.array(ExpenseClaimLineDtoSchema),
  note: z.string().nullable(),
  requestedBy: z.string().uuid(),
  decidedBy: z.string().uuid().nullable(),
  decidedAt: z.string().datetime().nullable(),
  decisionNote: z.string().nullable(),
  reimbursedAt: z.string().datetime().nullable(),
  reimbursementMethod: ExpenseReimbursementMethodSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type ExpenseClaimDto = z.infer<typeof ExpenseClaimDtoSchema>

export const CancelExpenseClaimResponseSchema = z.object({
  claim: ExpenseClaimDtoSchema,
})
export type CancelExpenseClaimResponse = z.infer<
  typeof CancelExpenseClaimResponseSchema
>

/**
 * ReimburseExpenseClaimSchema — POST .../reimburse body (SPEC §4 R5).
 * PAYROLL reimburses inside the payroll journal — and is REFUSED
 * with HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED, 409, until
 * payroll (#469) merges (AC4 open item: the payslip earning line
 * cannot be proven until then). CASH / BANK reimburses standalone
 * and posts `expense_reimbursement` (Dr EXPENSE_CLAIMS_PAYABLE,
 * Cr CASH or BANK). `paymentAccountId` names the payment account
 * ledger row when the method needs one (accounting precedent).
 */
export const ReimburseExpenseClaimSchema = z.object({
  method: ExpenseReimbursementMethodSchema,
  paymentAccountId: z.string().uuid().nullish(),
})
export type ReimburseExpenseClaimInput = z.infer<
  typeof ReimburseExpenseClaimSchema
>

export const ReimburseExpenseClaimResponseSchema = z.object({
  claim: ExpenseClaimDtoSchema,
})
export type ReimburseExpenseClaimResponse = z.infer<
  typeof ReimburseExpenseClaimResponseSchema
>

/**
 * RepostExpenseClaimPostingSchema — POST .../repost-posting body
 * (#963 repair path). The body carries only `paymentAccountId`
 * (uuid, nullish): it supplies the payment account for the
 * reimbursement event of a REIMBURSED claim, and is required in
 * that state because the account originally used is not stored on
 * the claim. It carries no date, amount or reason. Re-runs the
 * deterministic approval posting events for an APPROVED claim,
 * plus the reimbursement event for a REIMBURSED claim (stored
 * method, supplied payment account), so a claim diverged by the
 * old status-first order can be repaired. Already-posted events
 * are duplicate-source successes.
 */
export const RepostExpenseClaimPostingSchema = z.object({
  paymentAccountId: z.string().uuid().nullish(),
})
export type RepostExpenseClaimPostingInput = z.infer<
  typeof RepostExpenseClaimPostingSchema
>

export const ExpenseClaimParamSchema = z.object({
  expenseClaimId: z.string().uuid(),
})
export type ExpenseClaimParam = z.infer<typeof ExpenseClaimParamSchema>

export const ExpenseClaimOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  employeeId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  status: ExpenseClaimStatusSchema.optional(),
  expenseDateFrom: ExpenseDateSchema.optional(),
  expenseDateTo: ExpenseDateSchema.optional(),
})
export type ExpenseClaimOffsetListQuery = z.infer<
  typeof ExpenseClaimOffsetListQuerySchema
>

export const ExpenseClaimOffsetListResponseSchema = z.object({
  items: z.array(ExpenseClaimDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type ExpenseClaimOffsetListResponse = z.infer<
  typeof ExpenseClaimOffsetListResponseSchema
>

/** Decide / cancel / reimburse response: the claim in its new state. */
export const DecideExpenseClaimResponseSchema = z.object({
  claim: ExpenseClaimDtoSchema,
})
export type DecideExpenseClaimResponse = z.infer<
  typeof DecideExpenseClaimResponseSchema
>

/* ================= advance ================= */

/**
 * CreateExpenseAdvanceSchema — POST body (expenses SPEC §3, §4 R5).
 * `employeeId` is a soft reference (plain uuid, no FK — D-EMP-1).
 * The amount is a positive integer of minor units in the org
 * currency (H2). New advances start DRAFT, set by the service.
 * `settledAmountMinor` starts at "0" and is never sent by the client.
 */
export const CreateExpenseAdvanceSchema = z.object({
  employeeId: z.string().uuid(),
  amountMinor: ExpensePositiveAmountMinorSchema,
  currency: ExpenseCurrencySchema,
  purpose: z
    .string()
    .trim()
    .min(EXPENSE_PURPOSE_MIN_LENGTH)
    .max(EXPENSE_PURPOSE_MAX_LENGTH),
})
export type CreateExpenseAdvanceInput = z.infer<
  typeof CreateExpenseAdvanceSchema
>

/**
 * UpdateExpenseAdvanceSchema — PATCH body. Only DRAFT advances can
 * be edited (service rule, HR_ADVANCE_INVALID_STATE). Scalars:
 * omitted = unchanged · null = clear (nullable fields only) · value = set.
 */
export const UpdateExpenseAdvanceSchema = z
  .object({
    amountMinor: ExpensePositiveAmountMinorSchema.optional(),
    currency: ExpenseCurrencySchema.optional(),
    purpose: z
      .string()
      .trim()
      .min(EXPENSE_PURPOSE_MIN_LENGTH)
      .max(EXPENSE_PURPOSE_MAX_LENGTH)
      .optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateExpenseAdvanceInput = z.infer<
  typeof UpdateExpenseAdvanceSchema
>

/**
 * DecideExpenseAdvanceSchema — POST .../decide body (SPEC §4 R2, H12).
 * Same decide-twice / self-approval rules as claims
 * (HR_ADVANCE_ALREADY_DECIDED, 409; HR_ADVANCE_SELF_APPROVAL, 403).
 */
export const DecideExpenseAdvanceSchema = z.object({
  decision: ExpenseClaimDecisionSchema,
  note: z.string().trim().max(EXPENSE_DECISION_NOTE_MAX_LENGTH).nullish(),
})
export type DecideExpenseAdvanceInput = z.infer<
  typeof DecideExpenseAdvanceSchema
>

/** CancelExpenseAdvanceSchema — POST .../cancel body. Only a DRAFT or SUBMITTED advance can be cancelled. */
export const CancelExpenseAdvanceSchema = z.object({
  note: z.string().trim().max(EXPENSE_DECISION_NOTE_MAX_LENGTH).nullish(),
})
export type CancelExpenseAdvanceInput = z.infer<
  typeof CancelExpenseAdvanceSchema
>

/**
 * ExpenseAdvanceDtoSchema — the stored advance (expenses SPEC §3).
 * `balanceMinor` is `amountMinor - settledAmountMinor`, computed by
 * the service at read time; it is never stored. `givenAt` is null
 * until the advance is GIVEN; `settledAt` is null until it is
 * SETTLED (recovery through payroll sets the status to RECOVERED
 * and is recorded by the payroll run, not by this module).
 */
export const ExpenseAdvanceDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  employeeId: z.string().uuid(),
  amountMinor: ExpenseAmountMinorSchema,
  settledAmountMinor: ExpenseNonNegativeAmountMinorSchema,
  balanceMinor: ExpenseNonNegativeAmountMinorSchema,
  currency: ExpenseCurrencySchema,
  purpose: z.string(),
  status: ExpenseAdvanceStatusSchema,
  requestedBy: z.string().uuid(),
  decidedBy: z.string().uuid().nullable(),
  decidedAt: z.string().datetime().nullable(),
  decisionNote: z.string().nullable(),
  givenAt: z.string().datetime().nullable(),
  settledAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type ExpenseAdvanceDto = z.infer<typeof ExpenseAdvanceDtoSchema>

export const CancelExpenseAdvanceResponseSchema = z.object({
  advance: ExpenseAdvanceDtoSchema,
})
export type CancelExpenseAdvanceResponse = z.infer<
  typeof CancelExpenseAdvanceResponseSchema
>

/**
 * GiveExpenseAdvanceSchema — POST .../give body (SPEC §4 R5). Giving
 * an APPROVED advance posts `employee_advance_given` (Dr
 * EMPLOYEE_ADVANCES, Cr CASH or BANK) and moves the advance to
 * GIVEN. `paymentAccountId` names the payment account ledger row
 * when the method needs one (accounting precedent).
 */
export const GiveExpenseAdvanceSchema = z.object({
  method: ExpensePayoutMethodSchema,
  paymentAccountId: z.string().uuid().nullish(),
})
export type GiveExpenseAdvanceInput = z.infer<typeof GiveExpenseAdvanceSchema>

export const GiveExpenseAdvanceResponseSchema = z.object({
  advance: ExpenseAdvanceDtoSchema,
})
export type GiveExpenseAdvanceResponse = z.infer<
  typeof GiveExpenseAdvanceResponseSchema
>

/**
 * SettleExpenseAdvanceSchema — POST .../settle body (SPEC §4 R5).
 * Settling a GIVEN advance against receipts posts
 * `employee_advance_settled` (Dr expense account of the category,
 * Cr EMPLOYEE_ADVANCES). A settlement above the remaining balance
 * is refused with HR_ADVANCE_SETTLEMENT_EXCEEDS_BALANCE, 409.
 * The advance flips to SETTLED only when the settled amount
 * reaches the advance amount.
 */
export const SettleExpenseAdvanceSchema = z.object({
  amountMinor: ExpensePositiveAmountMinorSchema,
  categoryId: z.string().uuid(),
  expenseDate: ExpenseDateSchema,
  description: z
    .string()
    .trim()
    .min(EXPENSE_DESCRIPTION_MIN_LENGTH)
    .max(EXPENSE_DESCRIPTION_MAX_LENGTH),
})
export type SettleExpenseAdvanceInput = z.infer<
  typeof SettleExpenseAdvanceSchema
>

export const SettleExpenseAdvanceResponseSchema = z.object({
  advance: ExpenseAdvanceDtoSchema,
})
export type SettleExpenseAdvanceResponse = z.infer<
  typeof SettleExpenseAdvanceResponseSchema
>

/**
 * RecoverExpenseAdvanceSchema — POST .../recover body (SPEC §4 R5,
 * D-EXP-3 open with the accounting owner). Recovering a GIVEN advance
 * posts `employee_advance_recovered` for the FULL remaining balance
 * (Dr CASH or BANK, Cr EMPLOYEE_ADVANCES) and moves the advance to
 * RECOVERED. Mirrors GiveExpenseAdvanceSchema: method +
 * `paymentAccountId`. If the accounting owner rejects the standalone
 * event, delete this schema and the recover route — recovery stays
 * payroll-only.
 */
export const RecoverExpenseAdvanceSchema = z.object({
  method: ExpensePayoutMethodSchema,
  paymentAccountId: z.string().uuid().nullish(),
})
export type RecoverExpenseAdvanceInput = z.infer<
  typeof RecoverExpenseAdvanceSchema
>

export const RecoverExpenseAdvanceResponseSchema = z.object({
  advance: ExpenseAdvanceDtoSchema,
})
export type RecoverExpenseAdvanceResponse = z.infer<
  typeof RecoverExpenseAdvanceResponseSchema
>

/**
 * RepostExpenseAdvancePostingSchema — POST .../repost-posting body
 * (#963 repair path). Re-runs the deterministic given event for a
 * GIVEN / SETTLED / RECOVERED advance, the recovered event for a
 * RECOVERED advance, and — when the settlement fields are supplied
 * — one settlement event exactly as originally posted (amount,
 * category and the settled total after it, which keys its source
 * id). Method and payment account are not stored on the advance,
 * so the caller supplies the ones originally used.
 */
export const RepostExpenseAdvancePostingSchema = z.object({
  method: ExpensePayoutMethodSchema,
  paymentAccountId: z.string().uuid().nullish(),
  settlementAmountMinor: ExpensePositiveAmountMinorSchema.optional(),
  settlementCategoryId: z.string().uuid().optional(),
  settledTotalAfterMinor: ExpensePositiveAmountMinorSchema.optional(),
})
export type RepostExpenseAdvancePostingInput = z.infer<
  typeof RepostExpenseAdvancePostingSchema
>

export const ExpenseAdvanceParamSchema = z.object({
  expenseAdvanceId: z.string().uuid(),
})
export type ExpenseAdvanceParam = z.infer<typeof ExpenseAdvanceParamSchema>

export const ExpenseAdvanceOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  employeeId: z.string().uuid().optional(),
  status: ExpenseAdvanceStatusSchema.optional(),
})
export type ExpenseAdvanceOffsetListQuery = z.infer<
  typeof ExpenseAdvanceOffsetListQuerySchema
>

export const ExpenseAdvanceOffsetListResponseSchema = z.object({
  items: z.array(ExpenseAdvanceDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type ExpenseAdvanceOffsetListResponse = z.infer<
  typeof ExpenseAdvanceOffsetListResponseSchema
>

/** Decide / give / settle response: the advance in its new state. */
export const DecideExpenseAdvanceResponseSchema = z.object({
  advance: ExpenseAdvanceDtoSchema,
})
export type DecideExpenseAdvanceResponse = z.infer<
  typeof DecideExpenseAdvanceResponseSchema
>

/* ================= loan ================= */

/**
 * CreateExpenseLoanSchema — POST body (expenses SPEC §3, §4 R3).
 * `employeeId` is a soft reference (plain uuid, no FK — D-EMP-1).
 * The principal is a positive integer of minor units in the org
 * currency (H2). `installmentCount` is how many payroll deductions
 * repay the loan; the service derives the installment amounts at
 * approval — equal installments, rounding half up on the final minor
 * unit (H2), the last installment taking the remainder. No interest
 * in v1 (D-HR-14). New loans start DRAFT, set by the service.
 */
export const CreateExpenseLoanSchema = z.object({
  employeeId: z.string().uuid(),
  principalMinor: ExpensePositiveAmountMinorSchema,
  currency: ExpenseCurrencySchema,
  purpose: z
    .string()
    .trim()
    .min(EXPENSE_PURPOSE_MIN_LENGTH)
    .max(EXPENSE_PURPOSE_MAX_LENGTH),
  installmentCount: z
    .number()
    .int()
    .min(EXPENSE_LOAN_INSTALLMENTS_MIN)
    .max(EXPENSE_LOAN_INSTALLMENTS_MAX),
  firstDueDate: ExpenseDateSchema,
})
export type CreateExpenseLoanInput = z.infer<typeof CreateExpenseLoanSchema>

/**
 * UpdateExpenseLoanSchema — PATCH body. Only DRAFT loans can be
 * edited (service rule, HR_LOAN_INVALID_STATE). Scalars: omitted =
 * unchanged · null = clear (nullable fields only) · value = set.
 */
export const UpdateExpenseLoanSchema = z
  .object({
    principalMinor: ExpensePositiveAmountMinorSchema.optional(),
    currency: ExpenseCurrencySchema.optional(),
    purpose: z
      .string()
      .trim()
      .min(EXPENSE_PURPOSE_MIN_LENGTH)
      .max(EXPENSE_PURPOSE_MAX_LENGTH)
      .optional(),
    installmentCount: z
      .number()
      .int()
      .min(EXPENSE_LOAN_INSTALLMENTS_MIN)
      .max(EXPENSE_LOAN_INSTALLMENTS_MAX)
      .optional(),
    firstDueDate: ExpenseDateSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateExpenseLoanInput = z.infer<typeof UpdateExpenseLoanSchema>

/**
 * DecideExpenseLoanSchema — POST .../decide body (SPEC §4 R2–R3, H12).
 * Approving creates the installment schedule (one PENDING row per
 * installment, starting at `firstDueDate`) and moves the loan to
 * APPROVED; rejecting moves it to REJECTED. Same decide-twice /
 * self-approval rules as claims (HR_LOAN_ALREADY_DECIDED, 409;
 * HR_LOAN_SELF_APPROVAL, 403).
 */
export const DecideExpenseLoanSchema = z.object({
  decision: ExpenseClaimDecisionSchema,
  note: z.string().trim().max(EXPENSE_DECISION_NOTE_MAX_LENGTH).nullish(),
})
export type DecideExpenseLoanInput = z.infer<typeof DecideExpenseLoanSchema>

/** CancelExpenseLoanSchema — POST .../cancel body. Only a DRAFT or SUBMITTED loan can be cancelled. */
export const CancelExpenseLoanSchema = z.object({
  note: z.string().trim().max(EXPENSE_DECISION_NOTE_MAX_LENGTH).nullish(),
})
export type CancelExpenseLoanInput = z.infer<typeof CancelExpenseLoanSchema>

/**
 * ExpenseLoanInstallmentDtoSchema — one payroll deduction line
 * (expenses SPEC §3, §4 R3). Installments are created by the
 * service at approval, never by the client; a payroll run marks an
 * installment PAID in the same transaction as its approval, and
 * records the run in `payrollRunId`. The schedule is append-only:
 * installments are never edited or deleted (H8) — a correction is a
 * new loan decision, not a rewritten row.
 */
export const ExpenseLoanInstallmentDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  loanId: z.string().uuid(),
  sequence: z.number().int().min(1),
  dueDate: ExpenseDateSchema,
  amountMinor: ExpenseAmountMinorSchema,
  status: ExpenseLoanInstallmentStatusSchema,
  paidAt: z.string().datetime().nullable(),
  payrollRunId: z.string().uuid().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})
export type ExpenseLoanInstallmentDto = z.infer<
  typeof ExpenseLoanInstallmentDtoSchema
>

/**
 * ExpenseLoanDtoSchema — the stored loan (expenses SPEC §3).
 * `outstandingMinor` is the principal minus the PAID installments,
 * computed by the service at read time; it is never stored.
 * `installments` are embedded in the DTO so one read shows the
 * whole schedule. `disbursedAt` is null until the loan is DISBURSED.
 */
export const ExpenseLoanDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  employeeId: z.string().uuid(),
  principalMinor: ExpenseAmountMinorSchema,
  outstandingMinor: ExpenseNonNegativeAmountMinorSchema,
  currency: ExpenseCurrencySchema,
  purpose: z.string(),
  installmentCount: z.number().int(),
  status: ExpenseLoanStatusSchema,
  installments: z.array(ExpenseLoanInstallmentDtoSchema),
  firstDueDate: ExpenseDateSchema,
  requestedBy: z.string().uuid(),
  decidedBy: z.string().uuid().nullable(),
  decidedAt: z.string().datetime().nullable(),
  decisionNote: z.string().nullable(),
  disbursedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type ExpenseLoanDto = z.infer<typeof ExpenseLoanDtoSchema>

export const CancelExpenseLoanResponseSchema = z.object({
  loan: ExpenseLoanDtoSchema,
})
export type CancelExpenseLoanResponse = z.infer<
  typeof CancelExpenseLoanResponseSchema
>

/**
 * DisburseExpenseLoanSchema — POST .../disburse body (SPEC §4 R5).
 * Disbursing an APPROVED loan posts `employee_loan_disbursed` (Dr
 * EMPLOYEE_LOANS, Cr CASH or BANK) and moves the loan to DISBURSED.
 * `paymentAccountId` names the payment account ledger row when the
 * method needs one (accounting precedent).
 */
export const DisburseExpenseLoanSchema = z.object({
  method: ExpensePayoutMethodSchema,
  paymentAccountId: z.string().uuid().nullish(),
})
export type DisburseExpenseLoanInput = z.infer<typeof DisburseExpenseLoanSchema>

export const DisburseExpenseLoanResponseSchema = z.object({
  loan: ExpenseLoanDtoSchema,
})
export type DisburseExpenseLoanResponse = z.infer<
  typeof DisburseExpenseLoanResponseSchema
>

/**
 * RepostExpenseLoanPostingSchema — POST .../repost-posting body
 * (#963 repair path). Re-runs the deterministic disbursement event
 * for a DISBURSED loan with the method and payment account
 * originally used (neither is stored on the loan).
 */
export const RepostExpenseLoanPostingSchema = z.object({
  method: ExpensePayoutMethodSchema,
  paymentAccountId: z.string().uuid().nullish(),
})
export type RepostExpenseLoanPostingInput = z.infer<
  typeof RepostExpenseLoanPostingSchema
>

export const ExpenseLoanParamSchema = z.object({
  expenseLoanId: z.string().uuid(),
})
export type ExpenseLoanParam = z.infer<typeof ExpenseLoanParamSchema>

export const ExpenseLoanOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  employeeId: z.string().uuid().optional(),
  status: ExpenseLoanStatusSchema.optional(),
})
export type ExpenseLoanOffsetListQuery = z.infer<
  typeof ExpenseLoanOffsetListQuerySchema
>

export const ExpenseLoanInstallmentOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  status: ExpenseLoanInstallmentStatusSchema.optional(),
})
export type ExpenseLoanInstallmentOffsetListQuery = z.infer<
  typeof ExpenseLoanInstallmentOffsetListQuerySchema
>

export const ExpenseLoanInstallmentOffsetListResponseSchema = z.object({
  items: z.array(ExpenseLoanInstallmentDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type ExpenseLoanInstallmentOffsetListResponse = z.infer<
  typeof ExpenseLoanInstallmentOffsetListResponseSchema
>

export const ExpenseLoanOffsetListResponseSchema = z.object({
  items: z.array(ExpenseLoanDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type ExpenseLoanOffsetListResponse = z.infer<
  typeof ExpenseLoanOffsetListResponseSchema
>

/** Decide / disburse response: the loan in its new state. */
export const DecideExpenseLoanResponseSchema = z.object({
  loan: ExpenseLoanDtoSchema,
})
export type DecideExpenseLoanResponse = z.infer<
  typeof DecideExpenseLoanResponseSchema
>

/* ================= employee expense balances ================= */

/**
 * ExpenseEmployeeBalanceDtoSchema — the employee's open expense
 * position (expenses SPEC §7: employee statement of balances). All
 * figures are derived by the service at read time from the stored
 * documents; nothing here is a stored editable number. Amounts are
 * integer minor units in the organization currency (H2).
 */
export const ExpenseEmployeeBalanceDtoSchema = z.object({
  employeeId: z.string().uuid(),
  currency: ExpenseCurrencySchema,
  openClaimsMinor: ExpenseNonNegativeAmountMinorSchema,
  unreimbursedApprovedMinor: ExpenseNonNegativeAmountMinorSchema,
  openAdvancesMinor: ExpenseNonNegativeAmountMinorSchema,
  openLoansMinor: ExpenseNonNegativeAmountMinorSchema,
  asOfDate: ExpenseDateSchema,
})
export type ExpenseEmployeeBalanceDto = z.infer<
  typeof ExpenseEmployeeBalanceDtoSchema
>

export const ExpenseEmployeeBalanceQuerySchema = z.object({
  employeeId: z.string().uuid(),
  asOfDate: ExpenseDateSchema.optional(),
})
export type ExpenseEmployeeBalanceQuery = z.infer<
  typeof ExpenseEmployeeBalanceQuerySchema
>
