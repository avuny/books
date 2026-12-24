import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { Skeleton } from "@workspace/ui/components/skeleton"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useUnitCollection } from "../../unit-collection-module"
import { unitLabel } from "../../unit-module"
import { normalizeItem, useItem, useUpdateItemMutation } from "../item-api"
import type { ItemDto } from "../types"
import { toUpdateItemInput } from "./item-form-schema"
import { toCollectionUnitOptions } from "./collection-units"
import { AdvancedInventoryOffNotice } from "./advanced-inventory-off-notice"
import { UpdateItemForm, type UpdateItemFormValues } from "./update-item-form"
import {
  useItemFormCopy,
  useShelfLifeUnitOptions,
  useValuationOptions,
} from "./use-item-form-copy"
import { useItemPickers } from "./use-item-pickers"
import { useTaxClasses } from "../../tax-module/tax-api"
import { formatTaxClassOption } from "../../tax-module/use-tax-class-options"

type UpdateItemProps = {
  orgId: string
  /** The list rows are partial, so the item is loaded by id. */
  itemId: string
  onSuccess?: (item: ItemDto) => void
}

// Composition only: loads the item, wires strings + API behavior into the pure form.
export function UpdateItem({ orgId, itemId, onSuccess }: UpdateItemProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { i18n } = useTranslation()

  const { item, isLoading, error } = useItem(orgId, itemId)
  const { collection } = useUnitCollection(orgId, item?.unitCollectionId ?? "")
  const collectionUnits = useMemo(
    () => toCollectionUnitOptions(collection),
    [collection]
  )
  const updateMutation = useUpdateItemMutation(orgId)
  const copy = useItemFormCopy("update")
  const valuationOptions = useValuationOptions()
  const shelfLifeUnitOptions = useShelfLifeUnitOptions()
  // The current category and unit collection show their names before the lists are opened.
  const { classes: taxClasses } = useTaxClasses(orgId)
  const currentTaxClass = item?.taxClassId
    ? taxClasses.find((taxClass) => taxClass.id === item.taxClassId)
    : undefined
  const { pickers, dialogs } = useItemPickers(orgId, {
    category: item ? { id: item.categoryId, name: item.categoryName } : null,
    taxClass: currentTaxClass ? formatTaxClassOption(currentTaxClass, i18n.language) : null,
    unitCollection: collection
      ? { id: collection.id, name: collection.name }
      : item?.unitCollectionId
        ? { id: item.unitCollectionId, name: "" }
        : null,
    baseUnit: item
      ? { id: item.baseUnit.id, name: unitLabel(item.baseUnit) }
      : null,
  })

  // Called only when Zod validation passes (react-hook-form guards the fields).
  const handleSubmit = async (values: UpdateItemFormValues) => {
    if (!item) return
    setServerError(null)
    try {
      const response = await updateMutation.mutateAsync({
        orgId,
        itemId,
        data: toUpdateItemInput(values, item),
      })
      onSuccess?.(normalizeItem(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  if (isLoading) {
    return (
      <div className="grid gap-4" aria-busy>
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  if (!item) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <>
      <UpdateItemForm
        copy={copy}
        trackingNotice={
          <AdvancedInventoryOffNotice
            orgId={orgId}
            copy={copy.advancedInventoryOff}
          />
        }
        pickers={pickers}
        valuationOptions={valuationOptions}
        shelfLifeUnitOptions={shelfLifeUnitOptions}
        item={item}
        collectionUnits={collectionUnits}
        onSubmit={handleSubmit}
        isPending={updateMutation.isPending}
        errorMessage={serverError}
      />
      {dialogs}
    </>
  )
}
