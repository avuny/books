import { z } from "@avuny/zod"
import {
  CreateUnitSchema,
  UNIT_NAME_MAX_LENGTH,
  UpdateUnitSchema,
} from "@avuny/contracts"
import type {
  CreateUnitFormValues,
  UpdateUnitFormValues,
} from "./unit-form-types"

// The Arabic name is optional in the form: a blank field means "not set"
// (create) or "clear it" (update), so the form schema accepts "" where the
// API contract requires a non-empty string or null (#1223).
const formNameAr = z.string().trim().max(UNIT_NAME_MAX_LENGTH).optional()

export const createUnitFormSchema = CreateUnitSchema.extend({
  nameAr: formNameAr,
})
export type CreateUnitFormInput = z.input<typeof createUnitFormSchema>

export const updateUnitFormSchema = UpdateUnitSchema.safeExtend({
  nameAr: formNameAr,
})
export type UpdateUnitFormInput = z.input<typeof updateUnitFormSchema>

export function toCreateUnitInput(values: CreateUnitFormValues) {
  return {
    name: values.name.trim(),
    ...(values.nameAr?.trim() ? { nameAr: values.nameAr.trim() } : {}),
    symbol: values.symbol.trim(),
    type: values.type,
  }
}

export function toUpdateUnitInput(values: UpdateUnitFormValues) {
  return {
    ...(values.name !== undefined ? { name: values.name.trim() } : {}),
    ...(values.nameAr !== undefined
      ? { nameAr: values.nameAr.trim() ? values.nameAr.trim() : null }
      : {}),
    ...(values.symbol !== undefined ? { symbol: values.symbol.trim() } : {}),
    ...(values.isActive !== undefined ? { isActive: values.isActive } : {}),
  }
}
