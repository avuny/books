import { useEffect, useMemo, useState, type ReactNode } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"

import {
  FormShell,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
} from "@workspace/ui/blocks/form"
import { MultiStepFlow } from "@workspace/ui/blocks/multi-step"
import { Button } from "@workspace/ui/components/button"

import { ItemFields } from "./item-fields"
import {
  createItemFormSchema,
  getCreateItemDefaults,
  type CreateItemFormInput,
  type CreateItemFormValues,
} from "./item-form-schema"
import type {
  CollectionUnitOption,
  ItemFormCopy,
  ItemPickers,
  ShelfLifeUnitOption,
  ValuationOption,
} from "./item-form-types"
import { OpeningStockFields } from "./opening-stock-fields"
import { UnitPricesFields } from "./unit-prices-fields"

export type { CreateItemFormValues }

/** Create flow: 1. details, 2. optional prices per unit, 3. optional opening stock (stocked items only). */
export type CreateItemStep = "details" | "prices" | "stock"
const ALL_STEPS: readonly CreateItemStep[] = ["details", "prices", "stock"]

/** Fields each step owns; "Next" validates only these. */
const STEP_FIELDS: Record<CreateItemStep, (keyof CreateItemFormInput)[]> = {
  details: [
    "name",
    "description",
    "sku",
    "barcode",
    "categoryId",
    "unitMode",
    "baseUnitId",
    "unitCollectionId",
    "isInventoryTracked",
    "isBatchTracked",
    "isExpiryTracked",
    "defaultShelfLifeValue",
    "defaultShelfLifeUnit",
    "inventoryValuationMethod",
    "reorderPoint",
    // #1475: single-unit items take their base prices in step 1, because there is no prices step.
    "costPrice",
    "sellingPrice",
  ],
  prices: ["costPrice", "sellingPrice", "unitPrices"],
  stock: ["openingStockLines"],
}

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, k: string) =>
    String(values[k] ?? `{${k}}`)
  )

type CreateItemFormProps = {
  copy: ItemFormCopy
  /** Rendered under the tracking fields when Advanced Inventory is off (#824). */
  trackingNotice?: ReactNode
  pickers: ItemPickers
  valuationOptions: ValuationOption[]
  shelfLifeUnitOptions: ShelfLifeUnitOption[]
  defaultName?: string
  onSubmit: (values: CreateItemFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
  locationSource: AsyncOptionsSource
  comboboxCopy: AsyncComboboxCopy
  /** Units of the picked unit collection (base first). Empty until one is picked and loaded. */
  collectionUnits: CollectionUnitOption[]
  /** Called with the picked collection id (or undefined) so the caller can load its units. */
  onCollectionChange: (collectionId: string | undefined) => void
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function CreateItemForm({
  copy,
  trackingNotice,
  pickers,
  valuationOptions,
  shelfLifeUnitOptions,
  defaultName,
  onSubmit,
  isPending,
  errorMessage,
  locationSource,
  comboboxCopy,
  collectionUnits,
  onCollectionChange,
}: CreateItemFormProps) {
  // Derived schema (FORMS.md): built from the already-translated copy, so
  // the messages follow the user's language with no t() in this form.
  const schema = useMemo(
    () => createItemFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<CreateItemFormInput, unknown, CreateItemFormValues>({
    resolver: zodResolver(schema),
    defaultValues: getCreateItemDefaults(defaultName),
  })
  const [step, setStep] = useState<CreateItemStep>("details")

  const unitMode = useWatch({
    control: form.control,
    name: "unitMode",
  })
  // #1475: an item uses a single unit or a unit collection, never both. Only one picker is
  // rendered, so the other value is cleared here rather than left behind by a mode switch -
  // a stale id would otherwise be submitted with a mode that cannot carry it.
  const { setValue } = form
  useEffect(() => {
    if (unitMode === "single") setValue("unitCollectionId", "")
    else setValue("baseUnitId", "")
  }, [unitMode, setValue])
  const collectionId = useWatch({
    control: form.control,
    name: "unitCollectionId",
  })
  const isInventoryTracked = useWatch({
    control: form.control,
    name: "isInventoryTracked",
  })
  const isExpiryTracked = useWatch({
    control: form.control,
    name: "isExpiryTracked",
  })

  useEffect(() => {
    onCollectionChange((collectionId as string | undefined) || undefined)
  }, [collectionId, onCollectionChange])

  // #1475: single-unit items have no per-unit prices to set - the base price fields sit in
  // step 1 instead - so the prices step only exists for a collection. Opening stock needs
  // inventory tracking, so an untracked item stops before it.
  const steps = useMemo<readonly CreateItemStep[]>(
    () =>
      unitMode === "collection"
        ? isInventoryTracked
          ? ALL_STEPS
          : ALL_STEPS.slice(0, 2)
        : isInventoryTracked
          ? ["details", "stock"]
          : ["details"],
    [unitMode, isInventoryTracked]
  )
  const index = Math.max(0, steps.indexOf(step))
  const isFirst = index === 0
  const isLast = index === steps.length - 1

  const goNext = async () => {
    const valid = await form.trigger(STEP_FIELDS[step])
    if (valid) setStep(steps[index + 1] ?? step)
  }
  const goBack = () => setStep(steps[index - 1] ?? step)

  const stepDescription = {
    details: copy.steps.descriptionDetails,
    prices: copy.steps.descriptionPrices,
    stock: copy.steps.descriptionStock,
  }[step]

  const control = form.control

  return (
    <FormShell
      title={copy.title}
      description={stepDescription}
      errorMessage={errorMessage}
    >
      <form
        onSubmit={(event) => {
          // Enter inside a field must not create the item before the last step.
          if (!isLast) {
            event.preventDefault()
            void goNext()
            return
          }
          void form.handleSubmit((values) => onSubmit(values))(event)
        }}
        noValidate
        className="space-y-6"
      >
        <MultiStepFlow
          steps={steps}
          current={step}
          formatLabel={(position) => fill(copy.steps.stepLabel, position)}
          views={{
            details: () => (
              <div className="space-y-6">
                <ItemFields
                  control={control}
                  copy={copy}
                  trackingNotice={trackingNotice}
                  pickers={pickers}
                  valuationOptions={valuationOptions}
                  shelfLifeUnitOptions={shelfLifeUnitOptions}
                  disabled={isPending}
                  showPrices={unitMode === "single"}
                />
              </div>
            ),
            prices: () => (
              <UnitPricesFields
                control={control}
                copy={copy.unitPrices}
                units={collectionUnits}
                disabled={isPending}
              />
            ),
            stock: () => (
              <OpeningStockFields
                control={control}
                setValue={form.setValue}
                copy={copy.openingStock}
                locationSource={locationSource}
                comboboxCopy={comboboxCopy}
                units={unitMode === "collection" ? collectionUnits : []}
                isExpiryTracked={Boolean(isExpiryTracked)}
                disabled={isPending}
              />
            ),
          }}
        />

        <div className="flex gap-2">
          {!isFirst ? (
            <Button
              key="back"
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={goBack}
            >
              {copy.steps.back}
            </Button>
          ) : null}
          {isLast ? (
            <SubmitButton
              key="submit"
              className="flex-1"
              loading={isPending}
              label={copy.submitLabel}
              loadingLabel={copy.submittingLabel}
            />
          ) : (
            <Button
              key="next"
              type="button"
              className="flex-1"
              disabled={isPending}
              onClick={() => void goNext()}
            >
              {copy.steps.next}
            </Button>
          )}
        </div>
      </form>
    </FormShell>
  )
}
