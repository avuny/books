import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

/**
 * The copy hook only needs `t`; keys are returned as-is so the assertions can look for the key the
 * field came from. Anything else the UI blocks ask of i18n is unused by these forms.
 */
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

import type {
  AsyncComboboxCopy,
  AsyncOptionsSource,
} from "@workspace/ui/blocks/form"

import { UpdateItemForm } from "./update-item-form"
import type { CollectionUnitOption, ItemPickers } from "./item-form-types"
import {
  useItemFormCopy,
  useShelfLifeUnitOptions,
  useValuationOptions,
} from "./use-item-form-copy"
import type { ItemDto } from "../types"

const uuid = (n: number) => `a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a0${n}`

const source = (): AsyncOptionsSource => ({
  options: [],
  isLoading: false,
  isSearching: false,
  isError: false,
  hasNextPage: false,
  isFetchingNextPage: false,
  fetchNextPage: () => {},
  retry: () => {},
  search: "",
  onSearchChange: () => {},
  onOpenChange: () => {},
})

const comboboxCopy: AsyncComboboxCopy = {
  loading: "loading",
  loadingMore: "loadingMore",
  empty: "empty",
  error: "error",
  retry: "retry",
}

const pickers = (item: ItemDto): ItemPickers => ({
  category: {
    copy: comboboxCopy,
    source: source(),
    initialOption: { id: item.categoryId, name: item.categoryName },
  },
  unitCollection: {
    copy: comboboxCopy,
    source: source(),
    initialOption: item.unitCollectionId
      ? { id: item.unitCollectionId, name: "Weight" }
      : null,
  },
  baseUnit: {
    copy: comboboxCopy,
    source: source(),
    initialOption: { id: item.baseUnit.id, name: "Kilogram (kg)" },
  },
  taxClass: {
    copy: comboboxCopy,
    source: source(),
    initialOption: item.taxClassId
      ? { id: item.taxClassId, name: "Standard" }
      : null,
  },
  openingStockLocation: { copy: comboboxCopy, source: source() },
})

const item = (mode: ItemDto["unitMode"]): ItemDto => ({
  id: uuid(9),
  orgId: uuid(8),
  name: "Royal Cement",
  description: null,
  sku: null,
  barcode: null,
  categoryId: uuid(1),
  categoryName: "Cement",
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
  taxClassId: null,
  taxClass: null,
  unitMode: mode,
  canAssembled: false,
  isReturnable: true,
  isInventoryTracked: true,
  isBatchTracked: false,
  isExpiryTracked: false,
  expirySettings: null,
  inventoryValuationMethod: "fifo",
  isActive: true,
  allowNegativeStock: false,
  costPrice: "10.000000",
  sellingPrice: null,
  unitPrices: [],
  reorderPoint: null,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
})

const units: CollectionUnitOption[] = [
  { id: uuid(2), name: "Kilogram", symbol: "kg", factor: "1", isBase: true },
  { id: uuid(5), name: "Ton", symbol: "t", factor: "1000", isBase: false },
]

/** The update form, wired the way `UpdateItem` wires it. */
function UpdateHarness({
  mode,
  collectionUnits,
}: {
  mode: ItemDto["unitMode"]
  collectionUnits: CollectionUnitOption[]
}) {
  const copy = useItemFormCopy("update")
  const valuationOptions = useValuationOptions()
  const shelfLifeUnitOptions = useShelfLifeUnitOptions()
  const record = item(mode)

  return (
    <UpdateItemForm
      copy={copy}
      pickers={pickers(record)}
      valuationOptions={valuationOptions}
      shelfLifeUnitOptions={shelfLifeUnitOptions}
      item={record}
      collectionUnits={collectionUnits}
      onSubmit={() => {}}
      isPending={false}
    />
  )
}

const render = (mode: ItemDto["unitMode"], collectionUnits = units) =>
  renderToString(
    <UpdateHarness mode={mode} collectionUnits={collectionUnits} />
  )

describe("UpdateItemForm unit lock (#1475)", () => {
  it("shows the unit as a value, never as a control", () => {
    const html = render("collection")

    // No mode select and no unit picker: the unit is chosen once, at create.
    expect(html).not.toContain('id="unitMode"')
    expect(html).not.toContain('id="baseUnitId"')
    expect(html).not.toContain('id="unitCollectionId"')

    // The value it does show: the mode, the unit's own name and why it cannot change.
    expect(html).toContain("fields.unitMode.collection")
    expect(html).toContain("Weight")
    expect(html).toContain("fields.unitMode.locked")
  })

  it("a single-unit item shows its base unit and prices it as one unit", () => {
    const html = render("single")

    expect(html).toContain("fields.unitMode.single")
    expect(html).toContain("Kilogram (kg)")
    // No collection section, and the base prices are ordinary fields of the item.
    expect(html).not.toContain("unitPrices.sectionTitle")
    expect(html).toContain('id="costPrice"')
    expect(html).toContain('id="sellingPrice"')
  })

  it("a collection item prices every unit of the collection", () => {
    const html = render("collection")

    expect(html).toContain("unitPrices.sectionTitle")
    // The base unit's row. The per-unit rows are filled by an effect, so a server render has only
    // this one; the schema tests cover the rows themselves.
    expect(html).toContain('id="costPrice"')
    expect(html).toContain('id="sellingPrice"')
  })
})
