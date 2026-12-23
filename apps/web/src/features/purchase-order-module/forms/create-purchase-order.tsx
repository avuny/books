import { useEffect, useMemo, useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import {
  AsyncComboboxField,
  DatePickerField,
  FormShell,
  InputField,
  LineItems,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
import { useValidationMessages } from "@/features/lib/forms/use-validation-messages"
import { validationMessage } from "@/features/lib/forms/validation-messages"

import { useAsyncComboboxCopy } from "@/features/lib/options/use-async-combobox-copy"
import { usePartyOptions } from "@/features/party-module/options"

import {
  buildPurchaseOrderPayload,
  type PurchaseOrderFormLine,
  type PurchaseOrderFormValues,
} from "../build-payload"
import {
  bpsToPercent,
  currencyDigits,
  fromMinorUnits,
  isAutoPrice,
  pickUnitPrice,
  type ItemUnitPrices,
} from "../lib"
import { useTaxCodes } from "@/features/tax-module/tax-api"
import type { PurchaseOrderDto } from "../types"
import {
  fetchItemUnits,
  useConfirmPurchaseOrderMutation,
  useCreatePurchaseOrderMutation,
  useUpdatePurchaseOrderMutation,
  useItemSource,
  usePaymentTermOptions,
  usePurchaseOrderDefaults,
  useLocationSource,
  useStockLocationOptions,
  useWarehouseOptions,
} from "../purchase-order-api"

const blankLine = (locationId = ""): PurchaseOrderFormLine => ({
  itemId: "",
  locationId,
  unitId: "",
  orderedQty: "1",
  unitPrice: "0",
  discountMode: "percent",
  discountAmount: "0",
  discountRate: "0",
  taxRate: "0",
  taxCodeId: "",
  expectedDeliveryDate: "",
  notes: "",
})

type Props = {
  orgId: string
  /** When set, the form edits this draft order instead of creating one. */
  order?: PurchaseOrderDto
  onCreated: (id: string) => void
  onCancel: () => void
}

function orderToFormValues(order: PurchaseOrderDto): PurchaseOrderFormValues {
  const digits = currencyDigits(order.currency)
  return {
    partyId: order.partyId,
    orderDate: order.orderDate,
    expectedDeliveryDate: order.expectedDeliveryDate ?? "",
    paymentTermId: order.paymentTermId ?? "",
    warehouseId: order.warehouseId ?? "",
    supplierReference: order.supplierReference ?? "",
    notes: order.notes ?? "",
    lines: order.lines.map((l) => ({
      itemId: l.itemId,
      locationId: l.locationId,
      unitId: l.unitId,
      orderedQty: l.orderedQty,
      unitPrice: fromMinorUnits(l.unitPrice, digits),
      discountMode:
        l.discountRateBps === 0 && BigInt(l.discountAmount) > 0n
          ? "amount"
          : "percent",
      discountAmount: fromMinorUnits(l.discountAmount, digits),
      discountRate: bpsToPercent(l.discountRateBps),
      taxRate: bpsToPercent(l.taxRateBps),
      taxCodeId: l.taxCodeId ?? "",
      expectedDeliveryDate: l.expectedDeliveryDate ?? "",
      notes: l.notes ?? "",
    })),
  }
}

function toPrices(d: {
  baseUnitId: string
  costPrice: string | null
  unitCostPrices: Record<string, string>
  factorByUnit: Record<string, string>
}): ItemUnitPrices {
  return {
    baseUnitId: d.baseUnitId,
    costPrice: d.costPrice,
    byUnit: d.unitCostPrices,
    factorByUnit: d.factorByUnit,
  }
}

export function CreatePurchaseOrder({
  orgId,
  order,
  onCreated,
  onCancel,
}: Props) {
  const validationMessages = useValidationMessages()
  const { t } = useTranslation(["purchase-order", "item"])
  const viaGlobalRuleLabel = t("item:form.unitViaGlobalRule")
  const comboboxCopy = useAsyncComboboxCopy()
  const supplierSource = usePartyOptions(orgId, "VENDOR")
  const itemSource = useItemSource(orgId)
  const paymentTerms = usePaymentTermOptions(orgId)
  const { options: warehouseOptions } = useWarehouseOptions(orgId)
  const defaults = usePurchaseOrderDefaults(orgId)
  const { codes: taxCodes } = useTaxCodes(orgId)
  const purchaseCodes = useMemo(
    () =>
      taxCodes.filter(
        (c) =>
          c.status === "ACTIVE" &&
          (c.direction === "PURCHASES" || c.direction === "BOTH")
      ),
    [taxCodes]
  )
  const createMutation = useCreatePurchaseOrderMutation(orgId)
  const confirmMutation = useConfirmPurchaseOrderMutation(orgId)
  const updateMutation = useUpdatePurchaseOrderMutation(orgId)
  const isEdit = Boolean(order)

  const [serverError, setServerError] = useState<string | null>(null)
  const [unitMap, setUnitMap] = useState<
    Record<string, { value: string; label: string }[]>
  >({})
  const [priceMap, setPriceMap] = useState<Record<string, ItemUnitPrices>>({})

  const form = useForm<PurchaseOrderFormValues>({
    defaultValues: order
      ? orderToFormValues(order)
      : {
          partyId: "",
          orderDate: "",
          expectedDeliveryDate: "",
          paymentTermId: "",
          warehouseId: "",
          supplierReference: "",
          notes: "",
          lines: [blankLine()],
        },
  })

  const warehouseId = useWatch({ control: form.control, name: "warehouseId" })
  const effectiveWarehouse = warehouseId || warehouseOptions[0]?.value || ""
  const locationOptions = useStockLocationOptions(orgId, effectiveWarehouse)
  const locationSource = useLocationSource(orgId, effectiveWarehouse)
  const digits = useMemo(
    () => currencyDigits(order?.currency ?? defaults.currency ?? "USD"),
    [order?.currency, defaults.currency]
  )

  // When editing, load each line item's unit choices once so the unit selects are populated.
  useEffect(() => {
    if (!order) return
    const ids = [...new Set(order.lines.map((l) => l.itemId))]
    void Promise.all(
      ids.map((id) =>
        fetchItemUnits(orgId, id, viaGlobalRuleLabel).then(
          (d) => [id, d] as const
        )
      )
    ).then((pairs) => {
      setUnitMap(Object.fromEntries(pairs.map(([id, d]) => [id, d.units])))
      setPriceMap(Object.fromEntries(pairs.map(([id, d]) => [id, toPrices(d)])))
    })
  }, [order, orgId, viaGlobalRuleLabel])

  // When the unit of a line changes, follow the item's price for that unit
  // (unless the user typed their own price).
  useEffect(() => {
    const sub = form.watch((values, { name }) => {
      const m = /^lines\.(\d+)\.unitId$/.exec(name ?? "")
      if (!m) return
      const line = values.lines?.[Number(m[1])]
      if (!line?.itemId || !line.unitId) return
      const prices = priceMap[line.itemId]
      const next = pickUnitPrice(prices, line.unitId)
      if (next && isAutoPrice(prices, line.unitPrice)) {
        form.setValue(`lines.${Number(m[1])}.unitPrice`, next)
      }
    })
    return () => sub.unsubscribe()
  }, [form, priceMap])

  // Fields that default from the server/org (today, first warehouse) are applied at submit if left blank.
  const submit = (confirm: boolean) =>
    form.handleSubmit(async (values) => {
      setServerError(null)
      const filled: PurchaseOrderFormValues = {
        ...values,
        orderDate: values.orderDate || defaults.today || "",
        warehouseId: values.warehouseId || effectiveWarehouse,
        lines: values.lines.map((l) => ({
          ...l,
          locationId: l.locationId || locationOptions[0]?.value || "",
        })),
      }
      const built = buildPurchaseOrderPayload(filled, digits)
      if (!built.ok) {
        setServerError(
          built.message === "invalid-money"
            ? t("form.invalidMoney")
            : built.message === "invalid-rate"
              ? t("form.invalidRate")
              : built.message === "rate-conflict"
                ? t("form.rateConflict")
                : validationMessage({ code: built.code }, validationMessages)
        )
        return
      }
      try {
        if (order) {
          await updateMutation.mutateAsync({
            orgId,
            id: order.id,
            data: built.data,
          })
          onCreated(order.id)
          return
        }
        const res = await createMutation.mutateAsync({
          orgId,
          data: built.data,
        })
        const id = res.data.id
        if (confirm) await confirmMutation.mutateAsync({ orgId, id })
        onCreated(id)
      } catch (e) {
        setServerError(parseApiError(e).message || null)
      }
    })

  const pending =
    createMutation.isPending ||
    confirmMutation.isPending ||
    updateMutation.isPending

  const onItemChange = async (index: number, itemId: string) => {
    if (!itemId) return
    const details = await fetchItemUnits(orgId, itemId, viaGlobalRuleLabel)
    setUnitMap((m) => ({ ...m, [itemId]: details.units }))
    setPriceMap((m) => ({ ...m, [itemId]: toPrices(details) }))
    // Default the unit price from the item's cost price, unless the user already typed one.
    const typed = form.getValues(`lines.${index}.unitPrice`)
    if (details.costPrice && (!typed || Number(typed) === 0)) {
      form.setValue(`lines.${index}.unitPrice`, details.costPrice)
    }
    if (!form.getValues(`lines.${index}.unitId`)) {
      form.setValue(
        `lines.${index}.unitId`,
        details.baseUnitId || details.units[0]?.value || ""
      )
    }
    if (!form.getValues(`lines.${index}.locationId`) && locationOptions[0]) {
      form.setValue(`lines.${index}.locationId`, locationOptions[0].value)
    }
  }

  return (
    <FormShell
      title={isEdit ? t("form.editTitle") : t("form.title")}
      description={
        defaults.currency
          ? `${t("form.description")} ${t("form.currencyNote", { currency: defaults.currency })}`
          : t("form.description")
      }
      errorMessage={serverError}
    >
      <form onSubmit={submit(false)} noValidate className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <AsyncComboboxField
            control={form.control}
            name="partyId"
            copy={{
              label: t("form.supplier"),
              placeholder: t("form.supplierPlaceholder"),
            }}
            comboboxCopy={comboboxCopy}
            source={supplierSource}
            disabled={pending}
          />
          <SelectField
            control={form.control}
            name="warehouseId"
            copy={{ label: t("form.warehouse") }}
            options={warehouseOptions}
            disabled={pending}
          />
          <DatePickerField
            control={form.control}
            name="orderDate"
            copy={{ label: t("form.orderDate"), placeholder: defaults.today }}
            disabled={pending}
          />
          <DatePickerField
            control={form.control}
            name="expectedDeliveryDate"
            copy={{ label: t("form.expectedDelivery") }}
            disabled={pending}
          />
          <SelectField
            control={form.control}
            name="paymentTermId"
            copy={{
              label: t("form.paymentTerm"),
              placeholder: t("form.paymentTermPlaceholder"),
            }}
            options={paymentTerms}
            disabled={pending}
          />
          <InputField
            control={form.control}
            name="supplierReference"
            copy={{ label: t("form.supplierReference") }}
            type="text"
            disabled={pending}
          />
        </div>

        <InputField
          control={form.control}
          name="notes"
          copy={{ label: t("form.notes") }}
          type="text"
          disabled={pending}
        />

        <LineItems
          control={form.control}
          name="lines"
          blankLine={blankLine(locationOptions[0]?.value ?? "")}
          copy={{
            title: t("form.linesTitle"),
            addLine: t("form.addLine"),
            removeLine: t("form.removeLine"),
            noLines: t("form.noLines"),
            item: {
              label: t("lineFields.item"),
              placeholder: t("form.itemPlaceholder"),
            },
          }}
          itemSource={itemSource}
          itemComboboxCopy={comboboxCopy}
          itemPlaceholder={t("form.itemPlaceholder")}
          itemColSpan="sm:col-span-7"
          disabled={pending}
          onItemChange={onItemChange}
          renderFields={({ index, disabled, line }) => {
            const itemId =
              (line as PurchaseOrderFormLine | undefined)?.itemId ?? ""
            const units = itemId ? (unitMap[itemId] ?? []) : []
            return (
              <>
                <div className="sm:col-span-5">
                  <AsyncComboboxField
                    control={form.control}
                    name={`lines.${index}.locationId` as const}
                    copy={{
                      label: t("lineFields.location"),
                      placeholder: t("form.locationPlaceholder"),
                    }}
                    comboboxCopy={comboboxCopy}
                    source={locationSource}
                    disabled={disabled}
                  />
                </div>
                <div className="sm:col-span-3">
                  <SelectField
                    control={form.control}
                    name={`lines.${index}.unitId` as const}
                    copy={{ label: t("lineFields.unit") }}
                    options={units}
                    disabled={disabled}
                  />
                </div>
                <div className="sm:col-span-3">
                  <InputField
                    control={form.control}
                    name={`lines.${index}.orderedQty` as const}
                    copy={{ label: t("form.quantity") }}
                    type="text"
                    disabled={disabled}
                  />
                </div>
                <div className="sm:col-span-3">
                  <InputField
                    control={form.control}
                    name={`lines.${index}.unitPrice` as const}
                    copy={{ label: t("form.unitPrice") }}
                    type="text"
                    disabled={disabled}
                  />
                </div>
                <div className="sm:col-span-6">
                  <fieldset className="grid gap-2" disabled={disabled}>
                    <legend className="mb-1 text-sm font-medium text-foreground">
                      {t("form.discountMode")}
                    </legend>
                    <Controller
                      control={form.control}
                      name={`lines.${index}.discountMode` as const}
                      render={({ field }) => (
                        <div className="flex flex-wrap items-center gap-4">
                          {(["percent", "amount"] as const).map((mode) => (
                            <label
                              key={mode}
                              className="flex items-center gap-2 text-sm"
                            >
                              <input
                                type="radio"
                                className="accent-primary"
                                name={`discount-mode-${index}`}
                                checked={(field.value ?? "percent") === mode}
                                onChange={() => {
                                  field.onChange(mode)
                                  // Only one discount applies: clear the other so it is never sent.
                                  form.setValue(
                                    mode === "percent"
                                      ? `lines.${index}.discountAmount`
                                      : `lines.${index}.discountRate`,
                                    "0"
                                  )
                                }}
                              />
                              {mode === "percent"
                                ? t("form.discountModePercent")
                                : t("form.discountModeAmount")}
                            </label>
                          ))}
                        </div>
                      )}
                    />
                    {(line as PurchaseOrderFormLine | undefined)
                      ?.discountMode === "amount" ? (
                      <InputField
                        control={form.control}
                        name={`lines.${index}.discountAmount` as const}
                        copy={{ label: t("form.discount") }}
                        type="text"
                        disabled={disabled}
                      />
                    ) : (
                      <InputField
                        control={form.control}
                        name={`lines.${index}.discountRate` as const}
                        copy={{ label: t("form.discountRate") }}
                        type="text"
                        disabled={disabled}
                      />
                    )}
                  </fieldset>
                </div>
                {purchaseCodes.length > 0 ||
                (line as PurchaseOrderFormLine | undefined)?.taxCodeId ? (
                  <div className="sm:col-span-3">
                    <label className="flex flex-col gap-1 text-sm">
                      <span className="text-muted-foreground">
                        {t("form.taxCode")}
                      </span>
                      <select
                        className="h-9 rounded-md border bg-background px-2 text-sm"
                        key={purchaseCodes.length}
                        data-testid={`line-tax-code-${index}`}
                        disabled={disabled}
                        {...form.register(`lines.${index}.taxCodeId` as const, {
                          onChange: (e) => {
                            if (e.target.value)
                              form.setValue(
                                `lines.${index}.taxRate` as const,
                                "0"
                              )
                          },
                        })}
                      >
                        <option value="">{t("form.taxCodeNone")}</option>
                        {purchaseCodes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : null}
                {(line as PurchaseOrderFormLine | undefined)
                  ?.taxCodeId ? null : (
                  <div className="sm:col-span-3">
                    <InputField
                      control={form.control}
                      name={`lines.${index}.taxRate` as const}
                      copy={{ label: t("form.taxRate") }}
                      type="text"
                      disabled={disabled}
                    />
                  </div>
                )}
              </>
            )
          }}
        />

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            variant="ghost"
            onClick={onCancel}
            disabled={pending}
          >
            {t("form.cancel")}
          </Button>
          <SubmitButton
            className="flex-1"
            variant="outline"
            loading={
              (createMutation.isPending && !confirmMutation.isPending) ||
              updateMutation.isPending
            }
            label={isEdit ? t("form.update") : t("form.save")}
            loadingLabel={isEdit ? t("form.updating") : t("form.saving")}
          />
          {isEdit ? null : (
            <Button
              loading={pending}
              type="button"
              className="flex-1"
              disabled={pending}
              onClick={submit(true)}
            >
              {t("form.saveConfirm")}
            </Button>
          )}
        </div>
      </form>
    </FormShell>
  )
}
