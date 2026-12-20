import { describe, expect, it } from "vitest"

import { itemTranslationsAr, itemTranslationsEn } from "@avuny/contracts/item"

import type { ItemDto } from "../types"
import {
  createItemFormSchema,
  getCreateItemDefaults,
  getUpdateItemDefaults,
  toCreateItemInput,
  toUpdateItemInput,
  updateItemFormSchema,
  type ItemFormValidationStrings,
} from "./item-form-schema"

/** The locale files are the source of the messages, never literals here. */
const EN: ItemFormValidationStrings = itemTranslationsEn.validation
const AR: ItemFormValidationStrings = itemTranslationsAr.validation

/**
 * Distinct sentinels: if any message surfaces that is not one of these, it
 * is a zod default (or a leftover literal) leaking through, and the test
 * below fails. A schema built with these strings must surface only these.
 */
const SENTINEL: ItemFormValidationStrings = {
  invalidNumber: "SENTINEL_INVALID_NUMBER",
  chooseCategory: "SENTINEL_CHOOSE_CATEGORY",
  batchRequiresInventory: "SENTINEL_BATCH_REQUIRES_INVENTORY",
  expiryRequiresInventory: "SENTINEL_EXPIRY_REQUIRES_INVENTORY",
  shelfLifePair: "SENTINEL_SHELF_LIFE_PAIR",
  chooseUnitCollection: "SENTINEL_CHOOSE_UNIT_COLLECTION",
  chooseBaseUnit: "SENTINEL_CHOOSE_BASE_UNIT",
  openingStockLocationAndQuantity:
    "SENTINEL_OPENING_STOCK_LOCATION_AND_QUANTITY",
  openingStockManufactureDate: "SENTINEL_OPENING_STOCK_MANUFACTURE_DATE",
  nameTooShort: "SENTINEL_NAME_TOO_SHORT",
  nameTooLong: "SENTINEL_NAME_TOO_LONG",
  descriptionTooLong: "SENTINEL_DESCRIPTION_TOO_LONG",
  skuTooLong: "SENTINEL_SKU_TOO_LONG",
  barcodeTooLong: "SENTINEL_BARCODE_TOO_LONG",
  invalidUuid: "SENTINEL_INVALID_UUID",
  shelfLifeValueNotNumber: "SENTINEL_SHELF_LIFE_VALUE_NOT_NUMBER",
  shelfLifeValueNotPositive: "SENTINEL_SHELF_LIFE_VALUE_NOT_POSITIVE",
  shelfLifeValueNotInteger: "SENTINEL_SHELF_LIFE_VALUE_NOT_INTEGER",
  shelfLifeUnitInvalid: "SENTINEL_SHELF_LIFE_UNIT_INVALID",
  valuationMethodInvalid: "SENTINEL_VALUATION_METHOD_INVALID",
}

const CreateItemFormSchema = createItemFormSchema(EN)
const UpdateItemFormSchema = updateItemFormSchema(EN)

const uuid = (n: number) => `a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a0${n}`
const filled = {
  ...getCreateItemDefaults(),
  name: " Royal Cement ",
  categoryId: uuid(1),
}

const item: ItemDto = {
  id: uuid(9),
  orgId: uuid(8),
  name: "Royal Cement",
  description: null,
  sku: null,
  barcode: null,
  categoryId: uuid(1),
  categoryName: "Cement",
  taxClassId: null,
  taxClass: null,
  baseUnit: {
    id: uuid(2),
    orgId: null,
    name: "Kilogram",
    nameAr: "كيلوغرام",
    symbol: "kg",
    type: "weight",
    isActive: true,
    isSystem: true,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
  unitCollectionId: uuid(3),
  unitMode: "collection" as const,
  canAssembled: false,
  isReturnable: true,
  isInventoryTracked: true,
  isBatchTracked: false,
  isExpiryTracked: false,
  expirySettings: null,
  inventoryValuationMethod: "fifo",
  isActive: true,
  allowNegativeStock: false,
  costPrice: null,
  sellingPrice: null,
  unitPrices: [],
  reorderPoint: "20.000000",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
}

describe("CreateItemFormSchema category (audit B8)", () => {
  it("asks to choose a category instead of showing a raw UUID error", () => {
    const result = CreateItemFormSchema.safeParse({
      ...filled,
      baseUnitId: uuid(2),
      categoryId: "",
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === "categoryId")
      expect(issue?.message).toBe(EN.chooseCategory)
    }
  })
})

describe("CreateItemFormSchema", () => {
  // #1475: the mode decides which unit the item uses, and the pair stays exclusive.
  it("the mode decides which unit is required, and never both", () => {
    // Default mode is the single unit, so a first item needs no collection.
    expect(CreateItemFormSchema.safeParse(filled).success).toBe(false)
    expect(
      CreateItemFormSchema.safeParse({ ...filled, baseUnitId: uuid(2) }).success
    ).toBe(true)
    expect(
      CreateItemFormSchema.safeParse({
        ...filled,
        unitMode: "collection",
        unitCollectionId: uuid(3),
      }).success
    ).toBe(true)
    // Single mode with a collection and no base unit: the base unit is what is missing.
    expect(
      CreateItemFormSchema.safeParse({
        ...filled,
        unitMode: "single",
        unitCollectionId: uuid(3),
      }).success
    ).toBe(false)
    // Collection mode with a base unit: refused, an item uses one or the other.
    expect(
      CreateItemFormSchema.safeParse({
        ...filled,
        unitMode: "collection",
        unitCollectionId: uuid(3),
        baseUnitId: uuid(2),
      }).success
    ).toBe(false)
  })

  it("attaches the missing-unit failure to the control the dialog renders (#1121, #1475)", () => {
    // Single unit is the default mode, so the base-unit control is the one on screen and the
    // message belongs on it. In collection mode the collection control is the one rendered.
    const single = CreateItemFormSchema.safeParse(filled)
    expect(single.success).toBe(false)
    if (!single.success) {
      const issue = single.error.issues.find(
        (i) => i.message === EN.chooseBaseUnit
      )
      expect(issue?.path).toEqual(["baseUnitId"])
    }
    const collection = CreateItemFormSchema.safeParse({
      ...filled,
      unitMode: "collection",
    })
    expect(collection.success).toBe(false)
    if (!collection.success) {
      const issue = collection.error.issues.find(
        (i) => i.message === EN.chooseUnitCollection
      )
      expect(issue?.path).toEqual(["unitCollectionId"])
    }
  })

  it("requires inventory tracking for batch tracking", () => {
    const res = CreateItemFormSchema.safeParse({
      ...filled,
      baseUnitId: uuid(2),
      isInventoryTracked: false,
      isBatchTracked: true,
    })
    expect(res.success).toBe(false)
  })

  it("expiry tracking only needs inventory tracking (batches are implied)", () => {
    const base = {
      ...filled,
      baseUnitId: uuid(2),
      isInventoryTracked: true,
      isBatchTracked: false,
      isExpiryTracked: true,
    }
    const res = CreateItemFormSchema.safeParse(base)
    expect(res.success).toBe(true)
    if (res.success)
      expect(
        toCreateItemInput(res.data, { currencyDigits: 2 }).isBatchTracked
      ).toBe(true)
    expect(
      CreateItemFormSchema.safeParse({ ...base, isInventoryTracked: false })
        .success
    ).toBe(false)
  })

  it("reorder point: blank or a numeric(18, 6) string", () => {
    const base = { ...filled, baseUnitId: uuid(2) }
    expect(
      CreateItemFormSchema.safeParse({ ...base, reorderPoint: "" }).success
    ).toBe(true)
    expect(
      CreateItemFormSchema.safeParse({ ...base, reorderPoint: "12.5" }).success
    ).toBe(true)
    expect(
      CreateItemFormSchema.safeParse({ ...base, reorderPoint: "1e3" }).success
    ).toBe(false)
  })
})

describe("form values -> API input", () => {
  it("create: sends the picked unit source only, blank text as null", () => {
    const values = CreateItemFormSchema.parse({
      ...filled,
      baseUnitId: uuid(2),
    })
    const input = toCreateItemInput(values, { currencyDigits: 2 })
    expect(input).toMatchObject({
      name: "Royal Cement",
      description: null,
      baseUnitId: uuid(2),
      reorderPoint: null,
      costPrice: null,
      sellingPrice: null,
    })
    expect(input).not.toHaveProperty("unitCollectionId")

    const viaCollection = toCreateItemInput(
      CreateItemFormSchema.parse({
        ...filled,
        unitMode: "collection",
        unitCollectionId: uuid(3),
      }),
      { currencyDigits: 2 }
    )
    expect(viaCollection).toMatchObject({ unitCollectionId: uuid(3) })
    expect(viaCollection).not.toHaveProperty("baseUnitId")
  })

  it("create: keeps the per-line posting date and omits blank dates", () => {
    const values = CreateItemFormSchema.parse({
      ...filled,
      baseUnitId: uuid(2),
      openingStockLines: [
        {
          locationId: uuid(5),
          quantity: "50",
          manufacturedOn: "",
          postedAt: "2026-11-15",
        },
        { locationId: uuid(5), quantity: "7", manufacturedOn: "" },
      ],
    })
    const input = toCreateItemInput(values, { currencyDigits: 2 })
    expect(input.openingStock?.lines).toEqual([
      {
        locationId: uuid(5),
        quantity: "50",
        cost: null,
        manufacturedOn: null,
        postedAt: "2026-11-15",
      },
      { locationId: uuid(5), quantity: "7", cost: null, manufacturedOn: null },
    ])
    expect(input.openingStock).not.toHaveProperty("postedAt")
  })

  it("create: sends unit prices, drops empty rows", () => {
    const values = CreateItemFormSchema.parse({
      ...filled,
      baseUnitId: uuid(2),
      unitPrices: [
        { unitId: uuid(7), costPrice: "900", sellingPrice: "" },
        { unitId: uuid(8), costPrice: "", sellingPrice: "" },
      ],
    })
    // Item cost/selling prices stay MAJOR at the API (only opening-stock cost is minor).
    expect(toCreateItemInput(values, { currencyDigits: 2 }).unitPrices).toEqual(
      [{ unitId: uuid(7), costPrice: "900", sellingPrice: null }]
    )
  })

  it("create: a line cost defaults to its unit's cost price; unitId is omitted for the base unit", () => {
    const values = CreateItemFormSchema.parse({
      ...filled,
      baseUnitId: uuid(2),
      costPrice: "1",
      unitPrices: [{ unitId: uuid(7), costPrice: "900", sellingPrice: "" }],
      openingStockLines: [
        {
          locationId: uuid(5),
          quantity: "2",
          unitId: uuid(7),
          manufacturedOn: "",
        },
        {
          locationId: uuid(5),
          quantity: "3",
          unitId: uuid(2),
          manufacturedOn: "",
        },
        {
          locationId: uuid(5),
          quantity: "4",
          unitId: uuid(7),
          cost: "850",
          manufacturedOn: "",
        },
      ],
    })
    // Opening-stock cost is MINOR: typed and defaulted costs are converted with the currency exponent.
    const lines = toCreateItemInput(values, {
      baseUnitId: uuid(2),
      currencyDigits: 2,
    }).openingStock?.lines
    expect(lines?.map((l) => [l.unitId, l.cost])).toEqual([
      [uuid(7), "90000"],
      [undefined, "100"],
      [uuid(7), "85000"],
    ])
  })

  it("create: maps opening stock lines with cost", () => {
    const values = CreateItemFormSchema.parse({
      ...filled,
      baseUnitId: uuid(2),
      openingStockLines: [
        {
          locationId: uuid(5),
          quantity: "50",
          cost: "12.50",
          manufacturedOn: "",
        },
      ],
    })
    const input = toCreateItemInput(values, { currencyDigits: 2 })
    expect(input.openingStock?.lines).toEqual([
      {
        locationId: uuid(5),
        quantity: "50",
        cost: "1250",
        manufacturedOn: null,
      },
    ])
  })

  it("create: opening-stock cost converts major to minor with the currency exponent", () => {
    const values = CreateItemFormSchema.parse({
      ...filled,
      baseUnitId: uuid(2),
      openingStockLines: [
        {
          locationId: uuid(5),
          quantity: "1",
          cost: "12.50",
          manufacturedOn: "",
        },
        { locationId: uuid(5), quantity: "1", cost: "5", manufacturedOn: "" },
        {
          locationId: uuid(5),
          quantity: "1",
          cost: "0.123456",
          manufacturedOn: "",
        },
      ],
    })
    expect(
      toCreateItemInput(values, { currencyDigits: 2 }).openingStock?.lines.map(
        (l) => l.cost
      )
    ).toEqual(["1250", "500", "12.3456"])
    // Zero-exponent currency (e.g. JPY): the cost is already minor, no shift.
    expect(
      toCreateItemInput(values, { currencyDigits: 0 }).openingStock?.lines.map(
        (l) => l.cost
      )
    ).toEqual(["12.50", "5", "0.123456"])
    // Three-exponent currency (e.g. KWD).
    expect(
      toCreateItemInput(values, { currencyDigits: 3 }).openingStock?.lines.map(
        (l) => l.cost
      )
    ).toEqual(["12500", "5000", "123.456"])
  })

  it("create: requires manufacture date on opening stock lines when expiry tracked", () => {
    const invalid = CreateItemFormSchema.safeParse({
      ...filled,
      baseUnitId: uuid(2),
      isExpiryTracked: true,
      defaultShelfLifeValue: 12,
      defaultShelfLifeUnit: "MONTH",
      openingStockLines: [
        {
          locationId: uuid(5),
          quantity: "50",
          manufacturedOn: "",
        },
      ],
    })
    expect(invalid.success).toBe(false)

    const valid = CreateItemFormSchema.safeParse({
      ...filled,
      baseUnitId: uuid(2),
      isExpiryTracked: true,
      defaultShelfLifeValue: 12,
      defaultShelfLifeUnit: "MONTH",
      openingStockLines: [
        {
          locationId: uuid(5),
          quantity: "50",
          manufacturedOn: "2026-11-15",
        },
      ],
    })
    expect(valid.success).toBe(true)
  })

  it("update: pre-fills from the item and trims the padded reorder point", () => {
    const defaults = getUpdateItemDefaults(item)
    expect(defaults).toMatchObject({
      baseUnitId: uuid(2),
      reorderPoint: "20",
      description: "",
    })
  })

  it("sku and barcode: blank is sent as null, padded text is trimmed and leading zeros stay", () => {
    const blank = toCreateItemInput(
      CreateItemFormSchema.parse({ ...filled, baseUnitId: uuid(2) }),
      { currencyDigits: 2 }
    )
    expect(blank).toMatchObject({ sku: null, barcode: null })

    const given = toCreateItemInput(
      CreateItemFormSchema.parse({
        ...filled,
        baseUnitId: uuid(2),
        sku: " CEM-50 ",
        barcode: " 0012345 ",
      }),
      { currencyDigits: 2 }
    )
    expect(given).toMatchObject({ sku: "CEM-50", barcode: "0012345" })
  })

  it("sku and barcode: refuse values over the contract limits", () => {
    expect(
      CreateItemFormSchema.safeParse({
        ...filled,
        baseUnitId: uuid(2),
        sku: "x".repeat(101),
      }).success
    ).toBe(false)
    expect(
      CreateItemFormSchema.safeParse({
        ...filled,
        baseUnitId: uuid(2),
        barcode: "1".repeat(65),
      }).success
    ).toBe(false)
  })

  it("update: pre-fills sku and barcode and clearing them sends null", () => {
    const withCodes = { ...item, sku: "CEM-50", barcode: "0012345" }
    expect(getUpdateItemDefaults(withCodes)).toMatchObject({
      sku: "CEM-50",
      barcode: "0012345",
    })
    const cleared = UpdateItemFormSchema.parse({
      ...getUpdateItemDefaults(withCodes),
      sku: "",
      barcode: "",
    })
    expect(toUpdateItemInput(cleared, withCodes)).toMatchObject({
      sku: null,
      barcode: null,
    })
  })

  it("update: the base unit is sent only when it changed", () => {
    const same = UpdateItemFormSchema.parse(getUpdateItemDefaults(item))
    expect(toUpdateItemInput(same, item)).not.toHaveProperty("baseUnitId")

    const changed = UpdateItemFormSchema.parse({
      ...getUpdateItemDefaults(item),
      baseUnitId: uuid(4),
    })
    expect(toUpdateItemInput(changed, item)).toMatchObject({
      baseUnitId: uuid(4),
      reorderPoint: "20",
    })
  })

  it("update: taxClassId is sent when set, changed and cleared (#1838)", () => {
    // Set on an item with no class of its own.
    const set = UpdateItemFormSchema.parse({
      ...getUpdateItemDefaults(item),
      taxClassId: uuid(5),
    })
    expect(toUpdateItemInput(set, item)).toMatchObject({
      taxClassId: uuid(5),
    })

    // Changed from one class to another.
    const withClass = { ...item, taxClassId: uuid(5) }
    expect(getUpdateItemDefaults(withClass)).toMatchObject({
      taxClassId: uuid(5),
    })
    const changed = UpdateItemFormSchema.parse({
      ...getUpdateItemDefaults(withClass),
      taxClassId: uuid(6),
    })
    expect(toUpdateItemInput(changed, withClass)).toMatchObject({
      taxClassId: uuid(6),
    })

    // Cleared: the field is present and null, not omitted.
    const cleared = UpdateItemFormSchema.parse({
      ...getUpdateItemDefaults(withClass),
      taxClassId: "",
    })
    const input = toUpdateItemInput(cleared, withClass)
    expect(input).toHaveProperty("taxClassId")
    expect(input.taxClassId).toBeNull()
  })

  it("update: clearing the reorder point sends null (not undefined)", () => {
    const values = UpdateItemFormSchema.parse({
      ...getUpdateItemDefaults(item),
      reorderPoint: "",
    })
    expect(toUpdateItemInput(values, item).reorderPoint).toBeNull()
  })
})

/* ---------- validation messages come from the injected strings ---------- */

function issueMessages(
  schema: ReturnType<typeof createItemFormSchema>,
  input: unknown
): string[] {
  const result = schema.safeParse(input)
  if (result.success) return []
  return result.error.issues.map((issue) => issue.message)
}

function messageAt(
  schema: ReturnType<typeof createItemFormSchema>,
  input: unknown,
  path: string
): string | undefined {
  const result = schema.safeParse(input)
  if (result.success) return undefined
  return result.error.issues.find((issue) => issue.path.join(".") === path)
    ?.message
}

describe("item form validation messages (#1176)", () => {
  it("surfaces only the injected strings, never a zod default, for every reachable failure", () => {
    const schema = createItemFormSchema(SENTINEL)
    const allowed = new Set(Object.values(SENTINEL))
    // Every case the form can actually produce: the form's defaults always
    // supply every field with the right type, so a missing/wrong-typed field
    // (zod invalid_type) is not in this battery — it cannot surface in the app.
    const cases: Record<string, unknown>[] = [
      { ...filled, baseUnitId: uuid(2), name: "" },
      { ...filled, baseUnitId: uuid(2), name: "x".repeat(201) },
      { ...filled, baseUnitId: uuid(2), description: "x".repeat(2001) },
      { ...filled, baseUnitId: uuid(2), sku: "x".repeat(101) },
      { ...filled, baseUnitId: uuid(2), barcode: "1".repeat(65) },
      { ...filled, baseUnitId: uuid(2), categoryId: "" },
      { ...filled, baseUnitId: uuid(2), categoryId: "not-a-uuid" },
      { ...filled, baseUnitId: "not-a-uuid" },
      { ...filled, baseUnitId: "", unitCollectionId: "not-a-uuid" },
      { ...filled, baseUnitId: uuid(2), defaultShelfLifeValue: "abc" },
      { ...filled, baseUnitId: uuid(2), defaultShelfLifeValue: 0 },
      { ...filled, baseUnitId: uuid(2), defaultShelfLifeValue: -1 },
      { ...filled, baseUnitId: uuid(2), defaultShelfLifeValue: 1.5 },
      { ...filled, baseUnitId: uuid(2), defaultShelfLifeUnit: "WEEK" },
      { ...filled, baseUnitId: uuid(2), inventoryValuationMethod: "lifo" },
      { ...filled, baseUnitId: uuid(2), reorderPoint: "abc" },
      { ...filled, baseUnitId: uuid(2), costPrice: "1e3" },
      { ...filled, baseUnitId: uuid(2), sellingPrice: "12.34.56" },
      {
        ...filled,
        baseUnitId: uuid(2),
        unitPrices: [{ unitId: "bad", costPrice: "abc", sellingPrice: "xyz" }],
      },
      {
        ...filled,
        baseUnitId: uuid(2),
        openingStockLines: [
          {
            locationId: "bad",
            unitId: "bad",
            quantity: "abc",
            cost: "xyz",
          },
        ],
      },
      {
        ...filled,
        baseUnitId: uuid(2),
        openingStockLines: [{ locationId: uuid(5), quantity: "" }],
      },
      {
        ...filled,
        baseUnitId: uuid(2),
        openingStockLines: [{ locationId: "", quantity: "5" }],
      },
      {
        ...filled,
        baseUnitId: uuid(2),
        isExpiryTracked: true,
        openingStockLines: [
          { locationId: uuid(5), quantity: "5", manufacturedOn: "" },
        ],
      },
      {
        ...filled,
        baseUnitId: uuid(2),
        isInventoryTracked: false,
        isBatchTracked: true,
      },
      {
        ...filled,
        baseUnitId: uuid(2),
        isInventoryTracked: false,
        isExpiryTracked: true,
      },
      { ...filled, baseUnitId: uuid(2), defaultShelfLifeValue: 12 },
      { ...filled, baseUnitId: uuid(2), defaultShelfLifeUnit: "MONTH" },
      { ...filled, baseUnitId: "" },
      { ...filled, baseUnitId: uuid(2), unitCollectionId: uuid(3) },
    ]
    for (const input of cases) {
      const messages = issueMessages(schema, input)
      expect(messages.length, JSON.stringify(input)).toBeGreaterThan(0)
      for (const message of messages) {
        expect(allowed.has(message), message).toBe(true)
      }
    }
  })

  it("surfaces the Arabic strings when built with the Arabic locale", () => {
    const schema = createItemFormSchema(AR)
    const valid = { ...filled, baseUnitId: uuid(2) }
    expect(messageAt(schema, { ...valid, categoryId: "" }, "categoryId")).toBe(
      AR.chooseCategory
    )
    expect(
      messageAt(schema, { ...valid, reorderPoint: "abc" }, "reorderPoint")
    ).toBe(AR.invalidNumber)
    expect(
      messageAt(
        schema,
        { ...valid, isInventoryTracked: false, isBatchTracked: true },
        "isBatchTracked"
      )
    ).toBe(AR.batchRequiresInventory)
    expect(
      messageAt(
        schema,
        { ...valid, isInventoryTracked: false, isExpiryTracked: true },
        "isExpiryTracked"
      )
    ).toBe(AR.expiryRequiresInventory)
    expect(
      messageAt(
        schema,
        { ...valid, defaultShelfLifeValue: 12 },
        "defaultShelfLifeUnit"
      )
    ).toBe(AR.shelfLifePair)
    expect(
      messageAt(
        schema,
        { ...valid, defaultShelfLifeValue: 0 },
        "defaultShelfLifeValue"
      )
    ).toBe(AR.shelfLifeValueNotPositive)
    expect(
      messageAt(
        schema,
        { ...valid, defaultShelfLifeValue: 1.5 },
        "defaultShelfLifeValue"
      )
    ).toBe(AR.shelfLifeValueNotInteger)
    expect(
      messageAt(
        schema,
        { ...valid, defaultShelfLifeValue: "abc" },
        "defaultShelfLifeValue"
      )
    ).toBe(AR.shelfLifeValueNotNumber)
    expect(messageAt(schema, { ...valid, name: "" }, "name")).toBe(
      AR.nameTooShort
    )
    expect(
      messageAt(
        schema,
        {
          ...valid,
          isExpiryTracked: true,
          openingStockLines: [
            { locationId: uuid(5), quantity: "5", manufacturedOn: "" },
          ],
        },
        "openingStockLines"
      )
    ).toBe(AR.openingStockManufactureDate)
  })

  it("surfaces the English strings when built with the English locale", () => {
    const schema = createItemFormSchema(EN)
    const valid = { ...filled, baseUnitId: uuid(2) }
    expect(messageAt(schema, { ...valid, name: "x".repeat(201) }, "name")).toBe(
      EN.nameTooLong
    )
    expect(
      messageAt(
        schema,
        { ...valid, defaultShelfLifeUnit: "WEEK" },
        "defaultShelfLifeUnit"
      )
    ).toBe(EN.shelfLifeUnitInvalid)
    expect(
      messageAt(
        schema,
        { ...valid, inventoryValuationMethod: "lifo" },
        "inventoryValuationMethod"
      )
    ).toBe(EN.valuationMethodInvalid)
  })

  it("new-locale shape: a dictionary with the same keys needs no schema or component change", () => {
    // A future German dictionary, in-memory only: same key set as English,
    // different values. Nothing in the schema or the forms is touched.
    const DE: ItemFormValidationStrings = {
      invalidNumber: "Ungültige Zahl",
      chooseCategory: "Kategorie wählen",
      batchRequiresInventory: "Chargenverfolgung erfordert Bestandserfassung",
      expiryRequiresInventory: "Verfallsverfolgung erfordert Bestandserfassung",
      shelfLifePair:
        "Haltbarkeitswert und Einheit müssen beide angegeben oder beide leer sein",
      chooseUnitCollection: "Wählen Sie eine Einheitensammlung",
      chooseBaseUnit: "Wählen Sie eine Einheit",
      openingStockLocationAndQuantity:
        "Ort und Menge sind für jede Zeile erforderlich",
      openingStockManufactureDate:
        "Herstellungsdatum ist für jede Zeile erforderlich, wenn die Verfallsverfolgung aktiviert ist",
      nameTooShort: "Name ist erforderlich",
      nameTooLong: "Name darf höchstens 200 Zeichen haben",
      descriptionTooLong: "Beschreibung darf höchstens 2000 Zeichen haben",
      skuTooLong: "SKU darf höchstens 100 Zeichen haben",
      barcodeTooLong: "Barcode darf höchstens 64 Zeichen haben",
      invalidUuid: "Ungültige Kennung",
      shelfLifeValueNotNumber: "Geben Sie eine Zahl für die Haltbarkeit ein",
      shelfLifeValueNotPositive: "Haltbarkeit muss größer als 0 sein",
      shelfLifeValueNotInteger: "Haltbarkeit muss eine ganze Zahl sein",
      shelfLifeUnitInvalid: "Ungültige Haltbarkeitseinheit",
      valuationMethodInvalid: "Ungültige Bewertungsmethode",
    }
    expect(Object.keys(DE).sort()).toEqual(Object.keys(EN).sort())
    const schema = createItemFormSchema(DE)
    expect(
      messageAt(
        schema,
        { ...filled, baseUnitId: uuid(2), categoryId: "" },
        "categoryId"
      )
    ).toBe("Kategorie wählen")
    expect(
      messageAt(
        schema,
        { ...filled, baseUnitId: uuid(2), reorderPoint: "abc" },
        "reorderPoint"
      )
    ).toBe("Ungültige Zahl")
  })
})
