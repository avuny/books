import { useEffect, useMemo, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch, type Resolver } from "react-hook-form"
import { UpdateInventoryAdjustmentSchema } from "@avuny/contracts"
import {
  CalculatorField,
  FormShell,
  InputField,
  LineItems,
  SelectField,
  SubmitButton,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
} from "@workspace/ui/blocks/form"
import { cn } from "@workspace/ui/lib/utils"

import {
  costFieldsForDirection,
  formatUnitCostMinor,
} from "../lib/adjustment-line-validation"
import { calculateLineDifference } from "../lib/calculate-line-difference"
import type {
  InventoryAdjustmentDto,
  UpdateInventoryAdjustmentInput,
} from "../types"
import type {
  InventoryAdjustmentFormCopy,
  OptionItem,
} from "./inventory-adjustment-form-types"

export type UpdateInventoryAdjustmentFormValues = UpdateInventoryAdjustmentInput

const updateAdjustmentResolver: Resolver<
  UpdateInventoryAdjustmentFormValues
> = async (values, context, options) => {
  const sanitized = {
    ...values,
    lines: Array.isArray(values.lines)
      ? values.lines.filter((l) => Boolean(l && l.itemId))
      : values.lines,
  }
  return zodResolver(UpdateInventoryAdjustmentSchema)(
    sanitized as any,
    context,
    options
  )
}

type UpdateInventoryAdjustmentFormProps = {
  copy: InventoryAdjustmentFormCopy
  adjustment: InventoryAdjustmentDto
  warehouseOptions: OptionItem[]
  reasonOptions: OptionItem[]
  locationOptions: OptionItem[]
  itemSource: AsyncOptionsSource
  itemComboboxCopy: AsyncComboboxCopy
  unitOptionsMap?: Record<string, OptionItem[]>
  batchOptionsMap?: Record<string, OptionItem[]>
  itemBatchTrackedMap?: Record<string, boolean>
  onCreateBatch?: (
    itemId: string,
    batchNumber: string
  ) => Promise<string | null>
  onWarehouseChange?: (warehouseId: string) => void
  onItemChange?: (index: number, itemId: string) => void
  onSubmit: (values: UpdateInventoryAdjustmentFormValues) => void
  isPending: boolean
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
const trimZeros = (v?: string | null) =>
  v ? (v.includes(".") ? v.replace(/0+$/, "").replace(/\.$/, "") : v) : null

export function UpdateInventoryAdjustmentForm({
  copy,
  adjustment,
  warehouseOptions,
  reasonOptions,
  locationOptions,
  itemSource,
  itemComboboxCopy,
  unitOptionsMap = {},
  batchOptionsMap = {},
  itemBatchTrackedMap = {},
  onCreateBatch: _onCreateBatch,
  onWarehouseChange,
  onItemChange,
  onSubmit,
  isPending,
  errorMessage,
}: UpdateInventoryAdjustmentFormProps) {
  const initialReason = reasonOptions.find(
    (r) => r.value === adjustment.reasonId
  )
  const initialDirection: "DECREASE" | "INCREASE" =
    initialReason?.direction === "INCREASE" ? "INCREASE" : "DECREASE"
  const [direction, setDirection] = useState<"DECREASE" | "INCREASE">(
    initialDirection
  )

  const filteredReasonOptions = useMemo(() => {
    return reasonOptions.filter(
      (r) =>
        !r.direction ||
        r.direction === direction ||
        r.direction === "BOTH" ||
        r.code === "OTHER" ||
        r.label.toLowerCase().includes("other") ||
        r.label.includes("أخرى")
    )
  }, [reasonOptions, direction])

  const form = useForm<UpdateInventoryAdjustmentFormValues>({
    resolver: updateAdjustmentResolver,
    defaultValues: {
      date: adjustment.date,
      referenceNumber: adjustment.referenceNumber ?? "",
      warehouseId: adjustment.warehouseId,
      reasonId: adjustment.reasonId,
      description: adjustment.description ?? "",
      lines: adjustment.lines.map((l) => ({
        itemId: l.itemId,
        locationId: l.locationId,
        unitId: l.unitId,
        batchId: l.batchId ?? null,
        countedQuantity: l.countedQuantity,
        notes: l.notes ?? "",
        // stored as numeric(30,10): show it without trailing zeros
        unitCost: trimZeros(l.unitCost),
        zeroCostReason: (l.zeroCostReason ?? null) as "SAMPLE" | "PROMOTION" | "FREE_ISSUE" | "OTHER" | null,
        proposedUnitCost: trimZeros(l.proposedUnitCost),
      })),
    },
  })

  const watchedWarehouseId = useWatch({
    control: form.control,
    name: "warehouseId",
  })

  // Synchronize filtered reason options
  useEffect(() => {
    const currentReasonId = form.getValues("reasonId")
    if (filteredReasonOptions.length > 0) {
      const exists = filteredReasonOptions.some(
        (r) => r.value === currentReasonId
      )
      if (!exists) {
        form.setValue("reasonId", filteredReasonOptions[0].value)
      }
    }
  }, [filteredReasonOptions, form])

  useEffect(() => {
    if (watchedWarehouseId) {
      onWarehouseChange?.(watchedWarehouseId)
    }
  }, [watchedWarehouseId, onWarehouseChange])

  return (
    <FormShell
      title={copy.title}
      description={copy.description}
      errorMessage={errorMessage}
    >
      <form
        onSubmit={form.handleSubmit((values) =>
          onSubmit({
            ...values,
            // A decrease sends no cost (see costFieldsForDirection): the
            // read-only prefill is reference only, never a confirmed cost.
            lines: values.lines?.map((l) => ({
              ...l,
              ...costFieldsForDirection(direction, l),
            })),
          })
        )}
        noValidate
        className="space-y-6"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            control={form.control}
            name="date"
            copy={copy.date}
            type="date"
            disabled={isPending}
          />

          <InputField
            control={form.control}
            name="referenceNumber"
            copy={copy.referenceNumber}
            type="text"
            disabled={isPending}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField
            control={form.control}
            name="warehouseId"
            copy={copy.warehouse}
            options={warehouseOptions}
            disabled={isPending}
          />

          <div className="space-y-2">
            <label className="text-sm leading-none font-medium text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
              {copy.direction.label}
            </label>
            <div className="flex rounded-md border border-input bg-muted/40 p-1">
              {(["DECREASE", "INCREASE"] as const).map((dir) => {
                const isSelected = direction === dir
                const label =
                  dir === "DECREASE"
                    ? copy.direction.decrease
                    : copy.direction.increase
                return (
                  <button
                    key={dir}
                    type="button"
                    disabled={isPending}
                    onClick={() => setDirection(dir)}
                    className={cn(
                      "flex-1 cursor-pointer rounded-sm px-3 py-1.5 text-xs font-medium transition-all",
                      isSelected
                        ? "bg-background font-semibold text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField
            control={form.control}
            name="reasonId"
            copy={copy.reason}
            options={filteredReasonOptions}
            disabled={isPending}
          />

          <InputField
            control={form.control}
            name="description"
            copy={copy.formDescription}
            type="text"
            disabled={isPending}
          />
        </div>

        {/* Reusable Line Items Component */}
        <LineItems
          control={form.control}
          name="lines"
          blankLine={{
            itemId: "",
            locationId: locationOptions[0]?.value ?? "",
            unitId: "",
            batchId: null,
            countedQuantity: "0",
            notes: "",
          }}
          copy={{
            title: copy.linesTitle,
            addLine: copy.addLine,
            removeLine: copy.removeLine,
            noLines: copy.noLines,
            item: copy.fields.item,
          }}
          itemSource={itemSource}
          itemComboboxCopy={itemComboboxCopy}
          itemPlaceholder={copy.fields.item.placeholder}
          itemColSpan="sm:col-span-7"
          autoAppend={false}
          disabled={isPending}
          onItemChange={(index, itemId) => {
            onItemChange?.(index, itemId)
            const currentLoc = form.getValues(
              `lines.${index}.locationId` as any
            )
            if (!currentLoc && locationOptions.length > 0) {
              form.setValue(
                `lines.${index}.locationId` as any,
                locationOptions[0].value
              )
            }
          }}
          renderFields={({ index, disabled, line }) => {
            const lineData = line as any
            const itemId: string = lineData?.itemId ?? ""
            const itemUnits = itemId ? (unitOptionsMap[itemId] ?? []) : []
            const isBatchTracked = itemId
              ? (itemBatchTrackedMap[itemId] ?? false)
              : false
            const batchOptions = itemId ? (batchOptionsMap[itemId] ?? []) : []

            return (
              <>
                {/* Row 1 remainder: Location */}
                <div className="sm:col-span-5">
                  <SelectField
                    control={form.control}
                    name={`lines.${index}.locationId` as const}
                    copy={copy.fields.location}
                    options={locationOptions}
                    disabled={disabled}
                  />
                </div>

                {/* Row 2: Unit, Batch (conditional), Counted Quantity, Notes */}
                <div className="sm:col-span-3">
                  <SelectField
                    control={form.control}
                    name={`lines.${index}.unitId` as const}
                    copy={copy.fields.unit}
                    options={
                      itemUnits.length > 0
                        ? itemUnits
                        : [
                            {
                              value: lineData?.unitId || "base",
                              label: lineData?.unitId
                                ? "Selected unit"
                                : "Select unit",
                            },
                          ]
                    }
                    disabled={disabled}
                  />
                </div>

                {isBatchTracked && (
                  <div className="sm:col-span-3">
                    <SelectField
                      control={form.control}
                      name={`lines.${index}.batchId` as const}
                      copy={{ ...copy.fields.batch, required: true }}
                      options={batchOptions}
                      emptyLabel={copy.fields.batchEmpty}
                      disabled={disabled}
                    />
                  </div>
                )}

                <div className="sm:col-span-3">
                  <CalculatorField
                    control={form.control}
                    name={`lines.${index}.countedQuantity` as const}
                    copy={copy.fields.countedQuantity}
                    calculatorCopy={copy.calculator}
                    inputMode="decimal"
                    disabled={disabled}
                  />
                </div>

                <>
                  <div className="sm:col-span-3">
                    <InputField
                      control={form.control}
                      name={`lines.${index}.unitCost` as const}
                      copy={copy.fields.unitCost}
                      type="text"
                      disabled={disabled || direction === "DECREASE"}
                    />
                  </div>
                  {direction === "INCREASE" &&
                    String(lineData?.unitCost ?? "").trim() !== "" &&
                    Number(lineData?.unitCost) === 0 && (
                        <div className="sm:col-span-3">
                          <SelectField
                            control={form.control}
                            name={`lines.${index}.zeroCostReason` as const}
                            copy={copy.fields.zeroCostReason}
                            options={copy.fields.zeroCostReasons}
                            disabled={disabled}
                          />
                        </div>
                      )}
                </>

                <div className="sm:col-span-6">
                  <InputField
                    control={form.control}
                    name={`lines.${index}.notes` as const}
                    copy={copy.fields.notes}
                    type="text"
                    disabled={disabled}
                  />
                </div>
              </>
            )
          }}
          renderRowFooter={({ line }) => {
            const lineData = line as any
            const provisionalDiff = calculateLineDifference(
              lineData?.countedQuantity,
              0
            )
            return (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {copy.fields.difference}:{" "}
                  <strong className="text-foreground tabular-nums">
                    {provisionalDiff}
                  </strong>
                </span>
                {formatUnitCostMinor(lineData?.unitCost) && (
                  <span>
                    {copy.fields.unitCost.label}:{" "}
                    <strong className="text-foreground tabular-nums">
                      {formatUnitCostMinor(lineData?.unitCost)}
                    </strong>
                  </span>
                )}
              </div>
            )
          }}
        />

        <SubmitButton
          className="w-full"
          loading={isPending}
          label={copy.submitDraftLabel}
          loadingLabel={copy.submittingDraftLabel}
        />
      </form>
    </FormShell>
  )
}
