import type { ReactNode } from "react"
import { useWatch, type Control } from "react-hook-form"

import {
  AsyncComboboxField,
  InputField,
  SelectField,
} from "@workspace/ui/blocks/form"

import { CheckboxField } from "../../lib/forms/checkbox-field"
import type { CreateItemFormInput } from "./item-form-schema"
import type {
  ItemFormCopy,
  ItemPickers,
  ShelfLifeUnitOption,
  ValuationOption,
} from "./item-form-types"

type ItemFieldsProps = {
  /** Create and update inputs share the same shape. */
  control: Control<CreateItemFormInput, any, any>
  copy: ItemFormCopy
  pickers: ItemPickers
  valuationOptions: ValuationOption[]
  shelfLifeUnitOptions: ShelfLifeUnitOption[]
  /** Only the update form offers (de)activation. */
  showIsActive?: boolean
  /** Rendered under the tracking fields, e.g. why batches are off when Advanced Inventory is off. */
  trackingNotice?: ReactNode
  disabled: boolean
  /**
   * Show the base-unit cost and selling price inputs. The create form sets this in single-unit mode
   * (#1475), where there is no per-unit prices step; a collection shows its prices in
   * `UnitPricesFields` instead.
   */
  showPrices?: boolean
  /**
   * #1475: the unit is chosen once, at create. The update form passes this so the mode and the unit
   * show as values, not as controls - a unit change is rejected by the API and needs a migration.
   */
  unitsReadOnly?: boolean
}

/** The fields shared by the create and update forms. UI only. */
export function ItemFields({
  control,
  copy,
  pickers,
  valuationOptions,
  shelfLifeUnitOptions,
  showIsActive = false,
  trackingNotice,
  disabled,
  showPrices = true,
  unitsReadOnly = false,
}: ItemFieldsProps) {
  const { category, unitCollection, baseUnit } = pickers
  const unitMode =
    useWatch({ control, name: "unitMode" }) ?? ("single" as const)
  const isExpiryTracked = useWatch({ control, name: "isExpiryTracked" })

  // Read-only mode shows the unit the item was created with; the pickers carry its display name.
  const lockedUnitValue =
    unitMode === "collection"
      ? unitCollection?.initialOption?.name
      : baseUnit?.initialOption?.name

  const unitControls = (
    <>
      <SelectField
        control={control}
        name="unitMode"
        copy={{ label: copy.unitMode.label }}
        options={[
          { value: "single", label: copy.unitMode.single },
          { value: "collection", label: copy.unitMode.collection },
        ]}
        disabled={disabled}
      />

      {unitMode === "single" && baseUnit ? (
        <AsyncComboboxField
          control={control}
          name="baseUnitId"
          copy={copy.baseUnit}
          comboboxCopy={baseUnit.copy}
          source={baseUnit.source}
          initialOption={baseUnit.initialOption}
          createAction={baseUnit.createAction}
          editAction={baseUnit.editAction}
          disabled={disabled}
          placeholder={copy.baseUnit.placeholder}
        />
      ) : null}

      {unitMode === "collection" && unitCollection ? (
        <AsyncComboboxField
          control={control}
          name="unitCollectionId"
          copy={copy.unitCollection}
          comboboxCopy={unitCollection.copy}
          source={unitCollection.source}
          initialOption={unitCollection.initialOption}
          createAction={unitCollection.createAction}
          editAction={unitCollection.editAction}
          disabled={disabled}
          placeholder={copy.unitCollection.placeholder}
        />
      ) : null}
    </>
  )

  return (
    <>
      <InputField
        control={control}
        name="name"
        copy={copy.name}
        type="text"
        autoComplete="off"
        autoFocus
        disabled={disabled}
      />

      <InputField
        control={control}
        name="description"
        copy={copy.itemDescription}
        type="text"
        autoComplete="off"
        disabled={disabled}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          control={control}
          name="sku"
          copy={copy.sku}
          type="text"
          autoComplete="off"
          disabled={disabled}
        />
        <InputField
          control={control}
          name="barcode"
          copy={copy.barcode}
          type="text"
          inputMode="text"
          autoComplete="off"
          disabled={disabled}
        />
      </div>

      <AsyncComboboxField
        control={control}
        name="categoryId"
        copy={copy.category}
        comboboxCopy={category.copy}
        source={category.source}
        initialOption={category.initialOption}
        createAction={category.createAction}
        editAction={category.editAction}
        disabled={disabled}
        placeholder={copy.category.placeholder}
      />

      <AsyncComboboxField
        control={control}
        name="taxClassId"
        copy={copy.taxClass}
        comboboxCopy={pickers.taxClass.copy}
        source={pickers.taxClass.source}
        initialOption={pickers.taxClass.initialOption}
        disabled={disabled}
        placeholder={copy.taxClass.placeholder}
      />

      {/*
        #1475: the mode decides which unit control exists, and only that one is rendered -
        not both with one disabled. Khaled's 3 Dec rule is that an item uses one or the other.
        Single unit is the default, so a first item on an organization with global conversion
        rules needs no collection created first.
      */}
      {unitsReadOnly ? (
        <div className="grid gap-1">
          <span className="text-sm font-medium text-foreground">
            {copy.unitMode.label}
          </span>
          <p className="text-sm text-foreground">{copy.unitMode[unitMode]}</p>
          {lockedUnitValue ? (
            <p className="text-sm text-muted-foreground">{lockedUnitValue}</p>
          ) : null}
          {copy.unitMode.locked ? (
            <p className="text-xs text-muted-foreground">
              {copy.unitMode.locked}
            </p>
          ) : null}
        </div>
      ) : (
        unitControls
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <CheckboxField
          control={control}
          name="isInventoryTracked"
          label={copy.isInventoryTracked.label}
          description={copy.isInventoryTracked.description}
          disabled={disabled}
        />
        <CheckboxField
          control={control}
          name="isExpiryTracked"
          label={copy.isExpiryTracked.label}
          description={copy.isExpiryTracked.description}
          disabled={disabled}
        />
        <CheckboxField
          control={control}
          name="canAssembled"
          label={copy.canAssembled.label}
          disabled={disabled}
        />
        <CheckboxField
          control={control}
          name="isReturnable"
          label={copy.isReturnable.label}
          disabled={disabled}
        />
        <CheckboxField
          control={control}
          name="allowNegativeStock"
          label={copy.allowNegativeStock.label}
          disabled={disabled}
        />
        {showIsActive ? (
          <CheckboxField
            control={control}
            name="isActive"
            label={copy.isActive.label}
            disabled={disabled}
          />
        ) : null}
      </div>

      {trackingNotice}

      {isExpiryTracked ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <InputField
            control={control}
            name="defaultShelfLifeValue"
            copy={copy.shelfLifeValue}
            type="number"
            autoComplete="off"
            disabled={disabled}
          />
          <SelectField
            control={control}
            name="defaultShelfLifeUnit"
            copy={copy.shelfLifeUnit}
            options={shelfLifeUnitOptions}
            disabled={disabled}
            placeholder={copy.shelfLifeUnit.placeholder}
          />
        </div>
      ) : null}

      {/* Two fixed values: a short list stays a plain select, not an async combobox. */}
      <SelectField
        control={control}
        name="inventoryValuationMethod"
        copy={copy.valuationMethod}
        options={valuationOptions}
        disabled={disabled}
        placeholder={copy.valuationMethod.placeholder}
      />

      {showPrices ? (
        <>
          <InputField
            control={control}
            name="costPrice"
            copy={copy.costPrice}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            disabled={disabled}
          />

          <InputField
            control={control}
            name="sellingPrice"
            copy={copy.sellingPrice}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            disabled={disabled}
          />
        </>
      ) : null}

      <InputField
        control={control}
        name="reorderPoint"
        copy={copy.reorderPoint}
        type="text"
        autoComplete="off"
        disabled={disabled}
      />
    </>
  )
}
