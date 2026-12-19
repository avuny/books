import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import { INVENTORY_VALUATION_METHODS, SHELF_LIFE_UNITS } from "@avuny/contracts"

import type {
  ItemFormCopy,
  ShelfLifeUnitOption,
  ValuationOption,
} from "./item-form-types"

/** Builds the localized strings for the create or update form. */
export function useItemFormCopy(mode: "create" | "update"): ItemFormCopy {
  const { t } = useTranslation("item")

  // Memoized so the form's schema (built from copy.validation) is rebuilt
  // only when the language or mode changes, not on every render.
  return useMemo<ItemFormCopy>(
    () => ({
      title: t(`${mode}.title`),
      description: t(`${mode}.description`),
      validation: {
        invalidNumber: t("validation.invalidNumber"),
        chooseCategory: t("validation.chooseCategory"),
        batchRequiresInventory: t("validation.batchRequiresInventory"),
        expiryRequiresInventory: t("validation.expiryRequiresInventory"),
        shelfLifePair: t("validation.shelfLifePair"),
        chooseUnitCollection: t("validation.chooseUnitCollection"),
        chooseBaseUnit: t("validation.chooseBaseUnit"),
        openingStockLocationAndQuantity: t(
          "validation.openingStockLocationAndQuantity"
        ),
        openingStockManufactureDate: t(
          "validation.openingStockManufactureDate"
        ),
        nameTooShort: t("validation.nameTooShort"),
        nameTooLong: t("validation.nameTooLong"),
        descriptionTooLong: t("validation.descriptionTooLong"),
        skuTooLong: t("validation.skuTooLong"),
        barcodeTooLong: t("validation.barcodeTooLong"),
        invalidUuid: t("validation.invalidUuid"),
        shelfLifeValueNotNumber: t("validation.shelfLifeValueNotNumber"),
        shelfLifeValueNotPositive: t("validation.shelfLifeValueNotPositive"),
        shelfLifeValueNotInteger: t("validation.shelfLifeValueNotInteger"),
        shelfLifeUnitInvalid: t("validation.shelfLifeUnitInvalid"),
        valuationMethodInvalid: t("validation.valuationMethodInvalid"),
      },
      name: {
        label: t("fields.name.label"),
        required: true,
        placeholder: t("fields.name.placeholder"),
      },
      itemDescription: {
        label: t("fields.description.label"),
        placeholder: t("fields.description.placeholder"),
      },
      sku: {
        label: t("fields.sku.label"),
        placeholder: t("fields.sku.placeholder"),
      },
      barcode: {
        label: t("fields.barcode.label"),
        placeholder: t("fields.barcode.placeholder"),
      },
      taxClass: {
        label: t("fields.taxClass.label"),
        placeholder: t("fields.taxClass.placeholder"),
      },
      category: {
        label: t("fields.category.label"),
        required: true,
        placeholder: t("fields.category.placeholder"),
      },
      baseUnit: {
        label: t("fields.baseUnit.label"),
        // #1475: whichever of the two the mode renders is the field the schema requires, so both
        // carry the mark on create. Update renders neither as a control.
        required: mode === "create",
        placeholder: t("fields.baseUnit.placeholder"),
        description: t("fields.baseUnit.description"),
      },
      unitMode: {
        label: t("fields.unitMode.label"),
        single: t("fields.unitMode.single"),
        collection: t("fields.unitMode.collection"),
        // Update only: the unit is fixed at create (#1475), so the field shows a value, not a control.
        locked: t("fields.unitMode.locked"),
      },
      unitCollection: {
        label: t("fields.unitCollection.label"),
        // Required on create: the schema needs the collection or the legacy base unit, and the
        // create dialog offers only the collection. Update leaves it unmarked, it is not editable.
        required: mode === "create",
        placeholder: t("fields.unitCollection.placeholder"),
        description: t("fields.unitCollection.description"),
      },
      unitExclusive: t("fields.unitExclusive"),
      canAssembled: { label: t("fields.canAssembled.label") },
      isReturnable: { label: t("fields.isReturnable.label") },
      isInventoryTracked: { label: t("fields.isInventoryTracked.label") },
      isBatchTracked: {
        label: t("fields.isBatchTracked.label"),
        description: t("fields.isBatchTracked.description"),
      },
      advancedInventoryOff: {
        text: t("fields.isBatchTracked.moduleOff"),
        linkLabel: t("fields.isBatchTracked.moduleOffLink"),
      },
      isExpiryTracked: {
        label: t("fields.isExpiryTracked.label"),
        description: t("fields.isExpiryTracked.description"),
      },
      shelfLifeValue: {
        label: t("fields.shelfLifeValue.label"),
        placeholder: t("fields.shelfLifeValue.placeholder"),
      },
      shelfLifeUnit: {
        label: t("fields.shelfLifeUnit.label"),
        placeholder: t("fields.shelfLifeUnit.placeholder"),
      },
      valuationMethod: {
        label: t("fields.valuationMethod.label"),
        placeholder: t("fields.valuationMethod.placeholder"),
      },
      allowNegativeStock: { label: t("fields.allowNegativeStock.label") },
      reorderPoint: {
        label: t("fields.reorderPoint.label"),
        placeholder: t("fields.reorderPoint.placeholder"),
        description: t("fields.reorderPoint.description"),
      },
      costPrice: {
        label: t("fields.costPrice.label"),
        placeholder: t("fields.costPrice.placeholder"),
        description: t("fields.costPrice.description"),
      },
      sellingPrice: {
        label: t("fields.sellingPrice.label"),
        placeholder: t("fields.sellingPrice.placeholder"),
        description: t("fields.sellingPrice.description"),
      },
      isActive: { label: t("fields.isActive.label") },
      submitLabel: t(`${mode}.submitLabel`),
      submittingLabel: t(`${mode}.submittingLabel`),
      steps: {
        stepLabel: t("create.steps.stepLabel"),
        details: t("create.steps.details"),
        prices: t("create.steps.prices"),
        stock: t("create.steps.stock"),
        next: t("create.steps.next"),
        back: t("create.steps.back"),
        descriptionDetails: t("create.steps.descriptionDetails"),
        descriptionPrices: t("create.steps.descriptionPrices"),
        descriptionStock: t("create.steps.descriptionStock"),
      },
      unitPrices: {
        sectionTitle: t("fields.unitPrices.sectionTitle"),
        sectionDescription: t("fields.unitPrices.sectionDescription"),
        baseUnitTitle: t("fields.unitPrices.baseUnitTitle"),
        unitTitle: t("fields.unitPrices.unitTitle"),
        noOtherUnits: t("fields.unitPrices.noOtherUnits"),
        costPrice: {
          label: t("fields.unitPrices.costPrice.label"),
          placeholder: t("fields.unitPrices.costPrice.placeholder"),
        },
        sellingPrice: {
          label: t("fields.unitPrices.sellingPrice.label"),
          placeholder: t("fields.unitPrices.sellingPrice.placeholder"),
        },
      },
      openingStock: {
        sectionTitle: t("fields.openingStock.sectionTitle"),
        sectionDescription: t("fields.openingStock.sectionDescription"),
        addLine: t("fields.openingStock.addLine"),
        removeLine: t("fields.openingStock.removeLine"),
        empty: t("fields.openingStock.empty"),
        linesHeader: t("fields.openingStock.linesHeader"),
        line: {
          location: {
            label: t("fields.openingStock.line.location.label"),
            placeholder: t("fields.openingStock.line.location.placeholder"),
          },
          unit: {
            label: t("fields.openingStock.line.unit.label"),
            placeholder: t("fields.openingStock.line.unit.placeholder"),
          },
          postedAt: {
            label: t("fields.openingStock.line.postedAt.label"),
            placeholder: t("fields.openingStock.line.postedAt.placeholder"),
            description: t("fields.openingStock.line.postedAt.description"),
          },
          quantity: {
            label: t("fields.openingStock.line.quantity.label"),
            placeholder: t("fields.openingStock.line.quantity.placeholder"),
          },
          cost: {
            label: t("fields.openingStock.line.cost.label"),
            placeholder: t("fields.openingStock.line.cost.placeholder"),
          },
        },
        batch: {
          toggle: t("fields.openingStock.batch.toggle"),
          number: {
            label: t("fields.openingStock.batch.number.label"),
            placeholder: t("fields.openingStock.batch.number.placeholder"),
          },
          manufacturedOn: {
            label: t("fields.openingStock.batch.manufacturedOn.label"),
            placeholder: t(
              "fields.openingStock.batch.manufacturedOn.placeholder"
            ),
          },
          expiresOn: {
            label: t("fields.openingStock.batch.expiresOn.label"),
            placeholder: t("fields.openingStock.batch.expiresOn.placeholder"),
          },
        },
      },
    }),
    [t, mode]
  )
}

/** The fixed valuation methods with their localized names. */
export function useValuationOptions(): ValuationOption[] {
  const { t } = useTranslation("item")
  return INVENTORY_VALUATION_METHODS.map((method) => ({
    value: method,
    label: t(`labels.valuation.${method}`),
  }))
}

/** The fixed shelf life units with their localized names. */
export function useShelfLifeUnitOptions(): ShelfLifeUnitOption[] {
  const { t } = useTranslation("item")
  return SHELF_LIFE_UNITS.map((unit) => ({
    value: unit,
    label: t(`labels.shelfLifeUnit.${unit}`),
  }))
}
