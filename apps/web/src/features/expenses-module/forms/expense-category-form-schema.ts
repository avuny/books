import {
  CreateExpenseCategorySchema,
  EXPENSE_CATEGORY_CODE_MAX_LENGTH,
  EXPENSE_CATEGORY_CODE_MIN_LENGTH,
  EXPENSE_DESCRIPTION_MAX_LENGTH,
  EXPENSE_MAPPING_KEY_MAX_LENGTH,
  EXPENSE_NAME_MAX_LENGTH,
  EXPENSE_NAME_MIN_LENGTH,
  UpdateExpenseCategorySchema,
  type CreateExpenseCategoryInput,
  type ExpenseCategoryDto,
  type UpdateExpenseCategoryInput,
} from "@avuny/contracts"
import { z } from "zod"

import { fromMinorUnits, toMinorUnits } from "../lib/index.js"
import type { ExpensesFormValidationStrings } from "./expenses-form-validation.js"

const DECIMAL_PATTERN = /^\d+(\.\d+)?$/

/**
 * Category form. The approval threshold is a decimal major-unit string
 * (currency-agnostic: categories are not bound to a currency, so the
 * threshold is entered with 2 decimals); the payload builder converts
 * it to a minor-unit string and re-validates against the contract
 * schema (sales-order payload pattern).
 */
export const createExpenseCategoryFormSchema = (
  validation: ExpensesFormValidationStrings
) =>
  z
    .object({
      code: z.string(),
      nameEn: z.string(),
      nameAr: z.string(),
      descriptionEn: z.string().optional(),
      descriptionAr: z.string().optional(),
      expenseMappingKey: z.string().optional(),
      requiresReceipt: z.enum(["yes", "no"]),
      approvalThreshold: z.string(),
      /** Update only: the create input carries no status (DRAFT by default). */
      status: z.enum(["DRAFT", "ACTIVE", "INACTIVE"]).optional(),
    })
    .superRefine((values, ctx) => {
      if (
        values.code.trim().length < EXPENSE_CATEGORY_CODE_MIN_LENGTH ||
        values.code.trim().length > EXPENSE_CATEGORY_CODE_MAX_LENGTH
      ) {
        ctx.addIssue({
          code: "custom",
          message: validation.codeLength,
          path: ["code"],
        })
      }
      for (const field of ["nameEn", "nameAr"] as const) {
        if (
          values[field].trim().length < EXPENSE_NAME_MIN_LENGTH ||
          values[field].trim().length > EXPENSE_NAME_MAX_LENGTH
        ) {
          ctx.addIssue({
            code: "custom",
            message: validation.nameLength,
            path: [field],
          })
        }
      }
      for (const field of ["descriptionEn", "descriptionAr"] as const) {
        if (
          values[field] !== undefined &&
          values[field].trim().length > EXPENSE_DESCRIPTION_MAX_LENGTH
        ) {
          ctx.addIssue({
            code: "custom",
            message: validation.descriptionTooLong,
            path: [field],
          })
        }
      }
      if (
        values.expenseMappingKey !== undefined &&
        values.expenseMappingKey.trim().length > EXPENSE_MAPPING_KEY_MAX_LENGTH
      ) {
        ctx.addIssue({
          code: "custom",
          message: validation.mappingKeyTooLong,
          path: ["expenseMappingKey"],
        })
      }
      const threshold = values.approvalThreshold.trim()
      if (threshold !== "") {
        const fraction = threshold.split(".")[1] ?? ""
        // 2 decimals: categories carry no currency of their own.
        const minor = toMinorUnits(threshold, 2)
        if (
          !DECIMAL_PATTERN.test(threshold) ||
          fraction.length > 2 ||
          minor === null ||
          BigInt(minor) <= 0n
        ) {
          ctx.addIssue({
            code: "custom",
            message: validation.thresholdPositive,
            path: ["approvalThreshold"],
          })
        }
      }
    })

export type ExpenseCategoryFormValues = z.infer<
  ReturnType<typeof createExpenseCategoryFormSchema>
>

export function getCreateExpenseCategoryDefaults(): ExpenseCategoryFormValues {
  return {
    code: "",
    nameEn: "",
    nameAr: "",
    descriptionEn: "",
    descriptionAr: "",
    expenseMappingKey: "",
    requiresReceipt: "no",
    approvalThreshold: "",
    status: undefined,
  }
}

export function getUpdateExpenseCategoryDefaults(
  category: ExpenseCategoryDto
): ExpenseCategoryFormValues {
  return {
    code: category.code,
    nameEn: category.nameEn,
    nameAr: category.nameAr,
    descriptionEn: category.descriptionEn ?? "",
    descriptionAr: category.descriptionAr ?? "",
    expenseMappingKey: category.expenseMappingKey ?? "",
    requiresReceipt: category.requiresReceipt ? "yes" : "no",
    approvalThreshold:
      category.approvalThresholdMinor === null
        ? ""
        : fromMinorUnits(category.approvalThresholdMinor, 2),
    status: category.status,
  }
}

export type BuildExpenseCategoryPayloadResult =
  | {
      ok: true
      data: CreateExpenseCategoryInput | UpdateExpenseCategoryInput
    }
  | { ok: false; message: "invalid-money" | "invalid-input" }

export type CreateExpenseCategoryPayloadResult =
  | { ok: true; data: CreateExpenseCategoryInput }
  | { ok: false; message: "invalid-money" | "invalid-input" }

export type UpdateExpenseCategoryPayloadResult =
  | { ok: true; data: UpdateExpenseCategoryInput }
  | { ok: false; message: "invalid-money" | "invalid-input" }

export function buildExpenseCategoryPayload(
  values: ExpenseCategoryFormValues,
  update: false
): CreateExpenseCategoryPayloadResult
export function buildExpenseCategoryPayload(
  values: ExpenseCategoryFormValues,
  update: true
): UpdateExpenseCategoryPayloadResult
export function buildExpenseCategoryPayload(
  values: ExpenseCategoryFormValues,
  update: boolean
): BuildExpenseCategoryPayloadResult {
  const threshold = values.approvalThreshold.trim()
  let approvalThresholdMinor: string | null = null
  if (threshold !== "") {
    const minor = toMinorUnits(threshold, 2)
    if (minor === null) return { ok: false, message: "invalid-money" }
    approvalThresholdMinor = minor
  }
  const input = update
    ? {
        code: values.code.trim(),
        nameEn: values.nameEn.trim(),
        nameAr: values.nameAr.trim(),
        descriptionEn: values.descriptionEn?.trim()
          ? values.descriptionEn.trim()
          : null,
        descriptionAr: values.descriptionAr?.trim()
          ? values.descriptionAr.trim()
          : null,
        expenseMappingKey: values.expenseMappingKey?.trim()
          ? values.expenseMappingKey.trim()
          : null,
        requiresReceipt: values.requiresReceipt === "yes",
        approvalThresholdMinor,
        ...(values.status ? { status: values.status } : {}),
      }
    : {
        code: values.code.trim(),
        nameEn: values.nameEn.trim(),
        nameAr: values.nameAr.trim(),
        descriptionEn: values.descriptionEn?.trim()
          ? values.descriptionEn.trim()
          : null,
        descriptionAr: values.descriptionAr?.trim()
          ? values.descriptionAr.trim()
          : null,
        expenseMappingKey: values.expenseMappingKey?.trim()
          ? values.expenseMappingKey.trim()
          : null,
        requiresReceipt: values.requiresReceipt === "yes",
        approvalThresholdMinor,
      }
  const parsed = update
    ? UpdateExpenseCategorySchema.safeParse(input)
    : CreateExpenseCategorySchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "invalid-input" }
  return { ok: true, data: parsed.data }
}
