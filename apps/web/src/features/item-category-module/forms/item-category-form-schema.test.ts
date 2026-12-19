import { describe, expect, it } from "vitest"

import {
  createItemCategoryFormSchema,
  toCreateItemCategoryInput,
  toUpdateItemCategoryInput,
  type ItemCategoryFormValidation,
} from "./item-category-form-schema"

/** Sentinel copy (#1176, #1788): a message asserted here proves the schema reads the copy. */
const VALIDATION: ItemCategoryFormValidation = { nameRequired: "SENTINEL_NAME" }
const ItemCategoryFormSchema = createItemCategoryFormSchema(VALIDATION)

const uuid = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a01"
const base = { name: " Cement ", description: "", parentId: "", isActive: true }

describe("ItemCategoryFormSchema", () => {
  it("trims the name and treats a cleared parent as top level", () => {
    const values = ItemCategoryFormSchema.parse(base)
    expect(values.name).toBe("Cement")
    expect(values.parentId).toBeNull()
  })

  it("rejects an empty name and a malformed parent id", () => {
    expect(
      ItemCategoryFormSchema.safeParse({ ...base, name: "  " }).success
    ).toBe(false)
    expect(
      ItemCategoryFormSchema.safeParse({ ...base, parentId: "nope" }).success
    ).toBe(false)
  })
})

describe("form values -> API input", () => {
  it("create: blank description becomes null, parent is kept", () => {
    const values = ItemCategoryFormSchema.parse({ ...base, parentId: uuid })
    expect(toCreateItemCategoryInput(values)).toEqual({
      name: "Cement",
      description: null,
      parentId: uuid,
      taxClassId: null,
    })
  })

  it("maps a cleared tax class to null and keeps a set one (#1654)", () => {
    expect(
      toCreateItemCategoryInput(ItemCategoryFormSchema.parse(base)).taxClassId
    ).toBeNull()
    const withClass = toUpdateItemCategoryInput(
      ItemCategoryFormSchema.parse({ ...base, taxClassId: uuid })
    )
    expect(withClass.taxClassId).toBe(uuid)
  })

  it("rejects a malformed tax class id (#1654)", () => {
    expect(
      ItemCategoryFormSchema.safeParse({ ...base, taxClassId: "nope" }).success
    ).toBe(false)
  })

  it("update: sends every editable field, including isActive and a null parent", () => {
    const values = ItemCategoryFormSchema.parse({
      ...base,
      description: "Bags",
      isActive: false,
    })
    expect(toUpdateItemCategoryInput(values)).toEqual({
      name: "Cement",
      description: "Bags",
      parentId: null,
      taxClassId: null,
      isActive: false,
    })
  })
})
