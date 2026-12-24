import { z } from "@avuny/zod"
import {
  DEFAULT_INVENTORY_VALUATION_METHOD,
  INVENTORY_VALUATION_METHODS,
  ITEM_BARCODE_MAX_LENGTH,
  ITEM_DESCRIPTION_MAX_LENGTH,
  ITEM_NAME_MAX_LENGTH,
  ITEM_NAME_MIN_LENGTH,
  ITEM_SKU_MAX_LENGTH,
  SHELF_LIFE_UNITS,
  UNIT_QUANTITY_PATTERN,
} from "@avuny/contracts"

import { majorToMinorCost } from "../lib/money"
import type { CreateItemInput, ItemDto, UpdateItemInput } from "../types"

/**
 * Already-translated validation messages for the item forms, built by the
 * container from the `item` namespace (`copy.validation.*`) and passed in
 * here. The schema takes only strings: no `t()`, no locale branch, no code
 * naming any locale. Every message the form can surface is one of these;
 * there is no zod default left to leak in another language.
 *
 * English values are byte-identical to what the form showed before this
 * change (explicit literals, and zod's own defaults for the length / uuid /
 * enum / number checks); only the Arabic values are new.
 */
export type ItemFormValidationStrings = {
  invalidNumber: string
  chooseCategory: string
  batchRequiresInventory: string
  expiryRequiresInventory: string
  shelfLifePair: string
  chooseUnitCollection: string
  chooseBaseUnit: string
  openingStockLocationAndQuantity: string
  openingStockManufactureDate: string
  nameTooShort: string
  nameTooLong: string
  descriptionTooLong: string
  skuTooLong: string
  barcodeTooLong: string
  invalidUuid: string
  shelfLifeValueNotNumber: string
  shelfLifeValueNotPositive: string
  shelfLifeValueNotInteger: string
  shelfLifeUnitInvalid: string
  valuationMethodInvalid: string
}

const optionalPrice = (validation: ItemFormValidationStrings) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || UNIT_QUANTITY_PATTERN.test(v), {
      message: validation.invalidNumber,
    })
    .optional()

/** A cleared combobox gives "" (or undefined): both mean "nothing picked". */
const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value
const optionalId = (validation: ItemFormValidationStrings) =>
  z.preprocess(
    blankToUndefined,
    z.string().uuid({ error: validation.invalidUuid }).optional()
  )

/**
 * Form-level schema. Same bounds as the contracts schemas (they come from the same
 * constants); it only adds what a form needs: text inputs are always strings, a cleared
 * picker means "nothing", and a blank reorder point means "not set".
 *
 * Not reachable from the form, so deliberately left without an explicit
 * message: `invalid_type` (a field missing or of the wrong type). The form's
 * defaults always supply every field with the right type, and react-hook-form
 * only ever writes strings for text inputs and booleans for checkboxes, so
 * those issues cannot surface in the running app.
 */
function createItemFormShape(validation: ItemFormValidationStrings) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(ITEM_NAME_MIN_LENGTH, { error: validation.nameTooShort })
      .max(ITEM_NAME_MAX_LENGTH, { error: validation.nameTooLong }),
    description: z.string().trim().max(ITEM_DESCRIPTION_MAX_LENGTH, {
      error: validation.descriptionTooLong,
    }),
    /** Blank = no SKU / barcode (sent as null). */
    sku: z.string().trim().max(ITEM_SKU_MAX_LENGTH, {
      error: validation.skuTooLong,
    }),
    barcode: z.string().trim().max(ITEM_BARCODE_MAX_LENGTH, {
      error: validation.barcodeTooLong,
    }),
    categoryId: z.string().uuid({ error: validation.chooseCategory }),
    /** Blank = no class of its own: the category's class then answers (#1654). */
    taxClassId: optionalId(validation),
    // Khaled's 3 Dec rule: an item uses a single unit or a unit collection, never both.
    // The mode decides which control the form renders and which id it requires; the default
    // is the single unit, so a first item on an organization with global rules needs no
    // collection created first - which is the complaint this issue was filed for.
    unitMode: z.enum(["single", "collection"]).default("single"),
    baseUnitId: optionalId(validation),
    unitCollectionId: optionalId(validation),
    canAssembled: z.boolean(),
    isReturnable: z.boolean(),
    isInventoryTracked: z.boolean(),
    isBatchTracked: z.boolean().default(false),
    isExpiryTracked: z.boolean(),
    defaultShelfLifeValue: z.preprocess(
      blankToUndefined,
      z.coerce
        .number({ error: validation.shelfLifeValueNotNumber })
        .int({ error: validation.shelfLifeValueNotInteger })
        .positive({ error: validation.shelfLifeValueNotPositive })
        .optional()
    ),
    defaultShelfLifeUnit: z.preprocess(
      blankToUndefined,
      z
        .enum(SHELF_LIFE_UNITS, { error: validation.shelfLifeUnitInvalid })
        .optional()
    ),
    inventoryValuationMethod: z.enum(INVENTORY_VALUATION_METHODS, {
      error: validation.valuationMethodInvalid,
    }),
    allowNegativeStock: z.boolean(),
    reorderPoint: z
      .string()
      .trim()
      .refine((v) => v === "" || UNIT_QUANTITY_PATTERN.test(v), {
        message: validation.invalidNumber,
      }),
    costPrice: z
      .string()
      .trim()
      .refine((v) => v === "" || UNIT_QUANTITY_PATTERN.test(v), {
        message: validation.invalidNumber,
      }),
    sellingPrice: z
      .string()
      .trim()
      .refine((v) => v === "" || UNIT_QUANTITY_PATTERN.test(v), {
        message: validation.invalidNumber,
      }),
    isActive: z.boolean(),
    /** Prices of the non-base units of the collection (per 1 of that unit); blank = not set. */
    unitPrices: z
      .array(
        z.object({
          unitId: z.string().uuid({ error: validation.invalidUuid }),
          costPrice: optionalPrice(validation),
          sellingPrice: optionalPrice(validation),
        })
      )
      .optional(),
    openingStockLines: z
      .array(
        z.object({
          locationId: optionalId(validation),
          /** Unit the quantity and cost are entered in; blank = the base unit. */
          unitId: optionalId(validation),
          /** Posting date (YYYY-MM-DD) of this line; blank = today. */
          postedAt: z.string().trim().optional(),
          quantity: z
            .string()
            .trim()
            .refine((v) => v === "" || UNIT_QUANTITY_PATTERN.test(v), {
              message: validation.invalidNumber,
            }),
          cost: z
            .string()
            .trim()
            .refine((v) => v === "" || UNIT_QUANTITY_PATTERN.test(v), {
              message: validation.invalidNumber,
            })
            .optional(),
          manufacturedOn: z.string().trim().optional(),
        })
      )
      .optional(),
  })
}

const batchNeedsTracking = (v: {
  isBatchTracked: boolean
  isInventoryTracked: boolean
}) => !(v.isBatchTracked && !v.isInventoryTracked)

const expiryNeedsBatchAndTracking = (v: {
  isExpiryTracked: boolean
  isBatchTracked: boolean
  isInventoryTracked: boolean
}) => !(v.isExpiryTracked && !v.isInventoryTracked)

const shelfLifePairCheck = (v: {
  defaultShelfLifeValue?: number
  defaultShelfLifeUnit?: string
}) =>
  (v.defaultShelfLifeValue === undefined &&
    v.defaultShelfLifeUnit === undefined) ||
  (v.defaultShelfLifeValue !== undefined &&
    v.defaultShelfLifeUnit !== undefined)

/** Create: requires unitCollectionId (or legacy baseUnitId). */
export function createItemFormSchema(validation: ItemFormValidationStrings) {
  return (
    createItemFormShape(validation)
      .refine(batchNeedsTracking, {
        message: validation.batchRequiresInventory,
        path: ["isBatchTracked"],
      })
      .refine(expiryNeedsBatchAndTracking, {
        message: validation.expiryRequiresInventory,
        path: ["isExpiryTracked"],
      })
      .refine(shelfLifePairCheck, {
        message: validation.shelfLifePair,
        path: ["defaultShelfLifeUnit"],
      })
      // #1475: the mode decides which control exists, so each message is attached to the control
      // that is actually on screen. Before this, the dialog had no base-unit control at all and the
      // message had to sit on `unitCollectionId` (#1121); now both are rendered, one at a time.
      .refine((v) => v.unitMode !== "single" || v.baseUnitId !== undefined, {
        message: validation.chooseBaseUnit,
        path: ["baseUnitId"],
      })
      .refine(
        (v) => v.unitMode !== "collection" || v.unitCollectionId !== undefined,
        { message: validation.chooseUnitCollection, path: ["unitCollectionId"] }
      )
      // And the pair stays exclusive: the form clears the other value when the mode changes, so
      // this only fires for a caller that sets both by hand - which is exactly when it should.
      .refine(
        (v) => v.unitMode !== "single" || v.unitCollectionId === undefined,
        {
          message: validation.chooseUnitCollection,
          path: ["unitMode"],
        }
      )
      .refine(
        (v) => v.unitMode !== "collection" || v.baseUnitId === undefined,
        {
          message: validation.chooseBaseUnit,
          path: ["unitMode"],
        }
      )
      .refine(
        (v) => {
          if (!v.openingStockLines?.length) return true
          return v.openingStockLines.every((l) => {
            if (!l.locationId && !l.quantity) return true
            return Boolean(
              l.locationId && l.quantity && l.quantity.trim() !== ""
            )
          })
        },
        {
          message: validation.openingStockLocationAndQuantity,
          path: ["openingStockLines"],
        }
      )
      .refine(
        (v) => {
          if (!v.isExpiryTracked || !v.openingStockLines?.length) return true
          return v.openingStockLines.every((l) => {
            if (!l.locationId && !l.quantity) return true
            return Boolean(l.manufacturedOn && l.manufacturedOn.trim() !== "")
          })
        },
        {
          message: validation.openingStockManufactureDate,
          path: ["openingStockLines"],
        }
      )
  )
}

/** Update: the base unit may change; the unit collection is not editable here. */
export function updateItemFormSchema(validation: ItemFormValidationStrings) {
  return createItemFormShape(validation)
    .refine(batchNeedsTracking, {
      message: validation.batchRequiresInventory,
      path: ["isBatchTracked"],
    })
    .refine(expiryNeedsBatchAndTracking, {
      message: validation.expiryRequiresInventory,
      path: ["isExpiryTracked"],
    })
    .refine(shelfLifePairCheck, {
      message: validation.shelfLifePair,
      path: ["defaultShelfLifeUnit"],
    })
}

export type CreateItemFormSchema = ReturnType<typeof createItemFormSchema>
export type UpdateItemFormSchema = ReturnType<typeof updateItemFormSchema>
export type CreateItemFormInput = z.input<CreateItemFormSchema>
export type CreateItemFormValues = z.output<CreateItemFormSchema>
export type UpdateItemFormInput = z.input<UpdateItemFormSchema>
export type UpdateItemFormValues = z.output<UpdateItemFormSchema>

/** "20.000000" -> "20": the API pads numeric(18, 6); strings only, never floats. */
function trimQuantity(value: string): string {
  const [int = "", frac = ""] = value.trim().split(".")
  const trimmed = frac.replace(/0+$/, "")
  return trimmed ? `${int}.${trimmed}` : int
}

export const BLANK_OPENING_LINE = {
  locationId: "",
  unitId: "",
  quantity: "",
  cost: "",
  postedAt: "",
  manufacturedOn: "",
}

export function getCreateItemDefaults(
  defaultName?: string
): CreateItemFormInput {
  return {
    name: defaultName ?? "",
    description: "",
    sku: "",
    barcode: "",
    categoryId: "",
    taxClassId: "",
    unitMode: "single",
    baseUnitId: "",
    unitCollectionId: "",
    canAssembled: false,
    isReturnable: true,
    isInventoryTracked: true,
    isBatchTracked: false,
    isExpiryTracked: false,
    defaultShelfLifeValue: undefined,
    defaultShelfLifeUnit: undefined,
    inventoryValuationMethod: DEFAULT_INVENTORY_VALUATION_METHOD,
    allowNegativeStock: false,
    reorderPoint: "",
    costPrice: "",
    sellingPrice: "",
    isActive: true,
    unitPrices: [],
    // One empty line is always there; a line with no location and no quantity is ignored on submit.
    openingStockLines: [{ ...BLANK_OPENING_LINE }],
  }
}

export function getUpdateItemDefaults(item: ItemDto): UpdateItemFormInput {
  return {
    name: item.name,
    description: item.description ?? "",
    sku: item.sku ?? "",
    barcode: item.barcode ?? "",
    categoryId: item.categoryId,
    taxClassId: item.taxClassId ?? "",
    // #1475: the mode is fixed at create. Carrying it here keeps the form rendering the item's
    // real unit, instead of falling back to the "single" default of a collection item.
    unitMode: item.unitMode,
    baseUnitId: item.baseUnit.id,
    unitCollectionId: item.unitCollectionId ?? "",
    canAssembled: item.canAssembled,
    isReturnable: item.isReturnable,
    isInventoryTracked: item.isInventoryTracked,
    isBatchTracked: item.isBatchTracked,
    isExpiryTracked: item.isExpiryTracked,
    defaultShelfLifeValue:
      item.expirySettings?.defaultShelfLifeValue ?? undefined,
    defaultShelfLifeUnit:
      item.expirySettings?.defaultShelfLifeUnit ?? undefined,
    inventoryValuationMethod: item.inventoryValuationMethod,
    allowNegativeStock: item.allowNegativeStock,
    reorderPoint: item.reorderPoint ? trimQuantity(item.reorderPoint) : "",
    costPrice: item.costPrice ? trimQuantity(item.costPrice) : "",
    sellingPrice: item.sellingPrice ? trimQuantity(item.sellingPrice) : "",
    unitPrices: item.unitPrices.map((p) => ({
      unitId: p.unit.id,
      costPrice: p.costPrice ? trimQuantity(p.costPrice) : "",
      sellingPrice: p.sellingPrice ? trimQuantity(p.sellingPrice) : "",
    })),
    isActive: item.isActive,
  }
}

type UnitPriceValue = NonNullable<CreateItemFormValues["unitPrices"]>[number]

/** Rows with at least one price, in the API shape. Blank prices become null. */
export function toUnitPricesInput(rows: UnitPriceValue[] | undefined) {
  return (rows ?? [])
    .filter((r) => r.costPrice?.trim() || r.sellingPrice?.trim())
    .map((r) => ({
      unitId: r.unitId,
      costPrice: r.costPrice?.trim() || null,
      sellingPrice: r.sellingPrice?.trim() || null,
    }))
}

/**
 * `baseUnitId` (the base unit of the picked collection) lets a line entered in the base unit be sent
 * without a unitId. A line with no cost of its own defaults to the cost price set for its unit.
 * `currencyDigits` (decimal places of the organization currency) converts each opening-stock cost
 * from the MAJOR units the user sees to the MINOR-unit decimal string the item API expects; the
 * shift is exact, so a cost with up to 6 decimals stays exact ("0.123456" at exponent 2 becomes
 * "12.3456" minor).
 */
export function toCreateItemInput(
  values: CreateItemFormValues,
  context: { baseUnitId?: string; currencyDigits: number }
): CreateItemInput {
  const unitCost = (unitId: string | undefined) =>
    !unitId || unitId === context.baseUnitId
      ? values.costPrice?.trim() || null
      : values.unitPrices
          ?.find((p) => p.unitId === unitId)
          ?.costPrice?.trim() || null
  // The form-level schema already guarantees a plain decimal, so conversion cannot fail.
  const toMinorCost = (major: string | null) =>
    major === null
      ? null
      : (majorToMinorCost(major, context.currencyDigits) ?? major)

  const validLines = (values.openingStockLines ?? [])
    .filter((l) => l.locationId && l.quantity)
    .map((l) => {
      const unitId =
        l.unitId && l.unitId !== context.baseUnitId ? l.unitId : undefined
      const postedAt = l.postedAt?.trim()
      return {
        locationId: l.locationId!,
        quantity: l.quantity,
        cost: toMinorCost(l.cost?.trim() ? l.cost.trim() : unitCost(unitId)),
        manufacturedOn: l.manufacturedOn || null,
        ...(unitId ? { unitId } : {}),
        ...(postedAt ? { postedAt } : {}),
      }
    })

  return {
    name: values.name,
    description: values.description || null,
    sku: values.sku || null,
    barcode: values.barcode || null,
    categoryId: values.categoryId,
    taxClassId: values.taxClassId ?? null,
    ...(values.unitCollectionId
      ? { unitCollectionId: values.unitCollectionId }
      : {}),
    ...(!values.unitCollectionId && values.baseUnitId
      ? { baseUnitId: values.baseUnitId }
      : {}),
    canAssembled: values.canAssembled,
    isReturnable: values.isReturnable,
    isInventoryTracked: values.isInventoryTracked,
    // The batch checkbox is gone from the form: inventory-tracked items are always batch tracked.
    isBatchTracked: values.isInventoryTracked,
    isExpiryTracked: values.isExpiryTracked,
    expirySettings:
      values.isExpiryTracked &&
      values.defaultShelfLifeValue &&
      values.defaultShelfLifeUnit
        ? {
            defaultShelfLifeValue: values.defaultShelfLifeValue,
            defaultShelfLifeUnit: values.defaultShelfLifeUnit,
          }
        : null,
    inventoryValuationMethod: values.inventoryValuationMethod,
    allowNegativeStock: values.allowNegativeStock,
    reorderPoint: values.reorderPoint || null,
    costPrice: values.costPrice || null,
    sellingPrice: values.sellingPrice || null,
    unitPrices: toUnitPricesInput(values.unitPrices),
    openingStock: validLines.length > 0 ? { lines: validLines } : undefined,
  }
}

/** The unit collection is sent when changed; base unit is sent if explicitly modified. */
export function toUpdateItemInput(
  values: UpdateItemFormValues,
  current: ItemDto
): UpdateItemInput {
  return {
    name: values.name,
    description: values.description || null,
    sku: values.sku || null,
    barcode: values.barcode || null,
    categoryId: values.categoryId,
    // Always sent: a cleared picker parses to undefined and must clear the class (#1838).
    taxClassId: values.taxClassId ?? null,
    ...(values.unitCollectionId &&
    values.unitCollectionId !== current.unitCollectionId
      ? { unitCollectionId: values.unitCollectionId }
      : {}),
    ...(values.baseUnitId && values.baseUnitId !== current.baseUnit.id
      ? { baseUnitId: values.baseUnitId }
      : {}),
    canAssembled: values.canAssembled,
    isReturnable: values.isReturnable,
    isInventoryTracked: values.isInventoryTracked,
    isBatchTracked: values.isInventoryTracked,
    isExpiryTracked: values.isExpiryTracked,
    expirySettings:
      values.isExpiryTracked &&
      values.defaultShelfLifeValue &&
      values.defaultShelfLifeUnit
        ? {
            defaultShelfLifeValue: values.defaultShelfLifeValue,
            defaultShelfLifeUnit: values.defaultShelfLifeUnit,
          }
        : null,
    inventoryValuationMethod: values.inventoryValuationMethod,
    isActive: values.isActive,
    allowNegativeStock: values.allowNegativeStock,
    reorderPoint: values.reorderPoint || null,
    costPrice: values.costPrice || null,
    sellingPrice: values.sellingPrice || null,
    // The whole set: prices that were cleared are removed.
    unitPrices: toUnitPricesInput(values.unitPrices),
  }
}
