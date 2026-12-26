import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import type { PreviewAssemblyOrder200Data } from "@/api/model"
import { useAsyncComboboxCopy } from "@/features/lib/options/use-async-combobox-copy"
import {
  fetchItemUnits,
  useItemSource,
} from "@/features/purchase-order-module/purchase-order-api"
import {
  useAssemblyOrder,
  useAssemblyOrderAbilities,
  useAssemblyOrderBomOptions,
  useAssemblyOrderCostTypeOptions,
  useAssemblyOrderCurrencyDigits,
  useAssemblyOrderLocationOptions,
  useAssemblyOrderWarehouseOptions,
  useCreateAssemblyOrderMutation,
  usePreviewAssemblyOrderMutation,
  useUpdateAssemblyOrderMutation,
} from "../assembly-order-api"
import { fromMinorUnits, isValidQty, toMinorUnits } from "../lib/money"
import {
  AssemblyOrderFormView,
  type ComponentDraft,
  type CostDraft,
  type HeaderDraft,
  type OutputDraft,
  type SelectOption,
} from "./assembly-order-form-view"

type DraftOrder = import("@/api/model").GetAssemblyOrder200Data

const blankComponent = (): ComponentDraft => ({
  itemId: "",
  fromLocationId: "",
  unitId: "",
  quantity: "",
})
const blankCost = (): CostDraft => ({
  costTypeId: "",
  description: "",
  quantity: "",
  rate: "",
  amount: "",
  scalesWithQty: false,
})
const today = () => new Date().toISOString().slice(0, 10)

/**
 * Loads the order to edit (or to copy from) and mounts the form once it is there. Copy keeps the
 * source order's lines but saves a new draft, so it mounts without an order id.
 */
export function AssemblyOrderForm({
  orgId,
  orderId,
  copyFromOrderId,
  onSaved,
  onCancel,
}: {
  orgId: string
  orderId?: string
  /** Copy: the form starts from this order's lines but saves a new draft (SPEC section 7 actions). */
  copyFromOrderId?: string
  onSaved: (id: string) => void
  onCancel: () => void
}) {
  const sourceId = orderId ?? copyFromOrderId
  const { order: existing } = useAssemblyOrder(orgId, sourceId ?? "")
  if (sourceId && !existing) return null
  return (
    <AssemblyOrderFormInner
      key={sourceId ?? "new"}
      orgId={orgId}
      orderId={orderId}
      initial={existing ?? null}
      onSaved={onSaved}
      onCancel={onCancel}
    />
  )
}

function AssemblyOrderFormInner({
  orgId,
  orderId,
  initial,
  onSaved,
  onCancel,
}: {
  orgId: string
  orderId?: string
  initial: DraftOrder | null
  onSaved: (id: string) => void
  onCancel: () => void
}) {
  const { t } = useTranslation(["assembly-order", "item"])
  const abilities = useAssemblyOrderAbilities(orgId)
  const comboboxCopy = useAsyncComboboxCopy()
  const itemSource = useItemSource(orgId)
  const digits = useAssemblyOrderCurrencyDigits(orgId)
  const warehouseOptions = useAssemblyOrderWarehouseOptions(orgId)

  const [header, setHeader] = useState<HeaderDraft>({
    warehouseId: initial?.warehouseId ?? warehouseOptions[0]?.id ?? "",
    assemblyDate: initial?.assemblyDate ?? today(),
    bomId: initial?.bomId ?? "",
    notes: initial?.notes ?? "",
  })
  useEffect(() => {
    if (header.warehouseId || warehouseOptions.length === 0) return
    setHeader((h) =>
      h.warehouseId ? h : { ...h, warehouseId: warehouseOptions[0]!.id }
    )
  }, [header.warehouseId, warehouseOptions])

  const locationOptions: SelectOption[] = useAssemblyOrderLocationOptions(
    orgId,
    header.warehouseId
  ).map((l) => ({
    value: l.id,
    label: l.name,
  }))

  const [output, setOutput] = useState<OutputDraft>({
    itemId: initial?.outputs[0]?.itemId ?? "",
    unitId: initial?.outputs[0]?.unitId ?? "",
    quantity: initial?.outputs[0]?.quantity ?? "1",
    toLocationId: initial?.outputs[0]?.toLocationId ?? "",
    batchNumber: initial?.outputs[0]?.batchNumber ?? "",
    expiresOn: initial?.outputs[0]?.expiresOn ?? "",
  })
  const [components, setComponents] = useState<ComponentDraft[]>(
    initial
      ? initial.components.map((c) => ({
          itemId: c.itemId,
          fromLocationId: c.fromLocationId,
          unitId: c.unitId,
          quantity: c.quantity,
        }))
      : [blankComponent()]
  )
  const [costLines, setCostLines] = useState<CostDraft[]>(() =>
    initial
      ? initial.costLines.map((c) => ({
          costTypeId: c.costTypeId,
          description: c.description ?? "",
          quantity: c.quantity ?? "",
          rate: c.rateMinor ? fromMinorUnits(c.rateMinor, digits) : "",
          amount: fromMinorUnits(c.amountMinor, digits),
          scalesWithQty: c.scalesWithQty,
        }))
      : []
  )

  const costTypeOptions: SelectOption[] = useAssemblyOrderCostTypeOptions(
    orgId
  ).map((c) => ({
    value: c.id,
    label: c.name,
  }))
  const bomOptions: SelectOption[] = useAssemblyOrderBomOptions(
    orgId,
    output.itemId
  ).map((b) => ({
    value: b.id,
    label: b.label,
  }))

  const [unitMap, setUnitMap] = useState<Record<string, SelectOption[]>>({})
  const loadUnits = async (itemId: string) => {
    if (!itemId) return []
    if (unitMap[itemId]) return unitMap[itemId]
    const details = await fetchItemUnits(
      orgId,
      itemId,
      t("item:form.unitViaGlobalRule")
    )
    setUnitMap((m) => ({ ...m, [itemId]: details.units }))
    return details.units
  }

  useEffect(() => {
    if (!initial) return
    const ids = [
      initial.outputs[0]?.itemId,
      ...initial.components.map((c) => c.itemId),
    ].filter((id): id is string => Boolean(id))
    void Promise.all(
      ids.map((id) =>
        fetchItemUnits(orgId, id, t("item:form.unitViaGlobalRule")).then(
          (d) => [id, d.units] as const
        )
      )
    ).then((pairs) => setUnitMap(Object.fromEntries(pairs)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const create = useCreateAssemblyOrderMutation(orgId)
  const update = useUpdateAssemblyOrderMutation(orgId)
  const previewMutation = usePreviewAssemblyOrderMutation()
  const [preview, setPreview] = useState<PreviewAssemblyOrder200Data | null>(
    null
  )
  const [error, setError] = useState<string | null>(null)
  const pending =
    create.isPending || update.isPending || previewMutation.isPending

  const setComponent = (i: number, patch: Partial<ComponentDraft>) =>
    setComponents((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const setCost = (i: number, patch: Partial<CostDraft>) =>
    setCostLines((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)))

  const body = () => {
    if (!header.warehouseId || !header.assemblyDate) return null
    if (
      !output.itemId ||
      !output.unitId ||
      !output.toLocationId ||
      !isValidQty(output.quantity)
    )
      return null
    const rows = components.filter(
      (c) => c.itemId && c.fromLocationId && c.unitId
    )
    for (const c of rows)
      if (c.quantity.trim() && !isValidQty(c.quantity)) return null
    const costs = costLines
      .filter((c) => c.costTypeId)
      .map((c) => {
        const amountMinor = toMinorUnits(c.amount || "0", digits)
        const rateMinor = c.rate.trim() ? toMinorUnits(c.rate, digits) : null
        if (amountMinor === null || (c.rate.trim() && rateMinor === null))
          throw new Error("invalid")
        return {
          costTypeId: c.costTypeId,
          description: c.description.trim() || null,
          quantity: c.quantity.trim() || null,
          rateMinor,
          amountMinor,
          scalesWithQty: c.scalesWithQty,
        }
      })
    return {
      warehouseId: header.warehouseId,
      assemblyDate: header.assemblyDate,
      bomId: header.bomId || null,
      notes: header.notes.trim() || null,
      output: {
        itemId: output.itemId,
        unitId: output.unitId,
        quantity: output.quantity.trim(),
        toLocationId: output.toLocationId,
        batchNumber: output.batchNumber.trim() || null,
        expiresOn: output.expiresOn || null,
      },
      components: rows.map((c) => ({
        itemId: c.itemId,
        fromLocationId: c.fromLocationId,
        unitId: c.unitId,
        quantity: c.quantity.trim() || undefined,
      })),
      costLines: costs,
    }
  }

  const runPreview = async () => {
    setError(null)
    try {
      const payload = body()
      if (!payload) return setError(t("page.invalid"))
      const res = await previewMutation.mutateAsync({ orgId, data: payload })
      setPreview(res.data)
    } catch (e) {
      setError(parseApiError(e).message || t("page.invalid"))
    }
  }

  const save = async () => {
    setError(null)
    try {
      const payload = body()
      if (!payload) return setError(t("page.invalid"))
      if (orderId) {
        await update.mutateAsync({ orgId, id: orderId, data: payload })
        onSaved(orderId)
      } else {
        const res = await create.mutateAsync({ orgId, data: payload })
        onSaved(res.data.id)
      }
    } catch (e) {
      setError(parseApiError(e).message || t("page.invalid"))
    }
  }

  return (
    <AssemblyOrderFormView
      orderId={orderId}
      canWrite={orderId ? abilities.canUpdate : abilities.canCreate}
      pending={pending}
      saving={create.isPending || update.isPending}
      error={error}
      header={header}
      onHeaderChange={(patch) => setHeader((h) => ({ ...h, ...patch }))}
      warehouses={warehouseOptions.map((w) => ({ value: w.id, label: w.name }))}
      bomOptions={bomOptions}
      output={output}
      onOutputChange={(patch) => setOutput((o) => ({ ...o, ...patch }))}
      onOutputItemChange={(itemId) => {
        setOutput((o) => ({ ...o, itemId, unitId: "" }))
        void loadUnits(itemId).then((units) =>
          setOutput((o) =>
            o.unitId || o.itemId !== itemId
              ? o
              : { ...o, unitId: units[0]?.value ?? "" }
          )
        )
      }}
      locations={locationOptions}
      outputUnitOptions={unitMap[output.itemId] ?? []}
      components={components}
      onComponentChange={setComponent}
      onComponentItemChange={(i, itemId) => {
        setComponent(i, { itemId, unitId: "" })
        void loadUnits(itemId)
      }}
      onAddComponent={() => setComponents((cs) => [...cs, blankComponent()])}
      onRemoveComponent={(i) =>
        setComponents((cs) => cs.filter((_, j) => j !== i))
      }
      unitOptions={(itemId) => unitMap[itemId] ?? []}
      costLines={costLines}
      onCostChange={setCost}
      onAddCostLine={() => setCostLines((cs) => [...cs, blankCost()])}
      costTypeOptions={costTypeOptions}
      itemSource={itemSource}
      comboboxCopy={comboboxCopy}
      preview={preview}
      onPreview={runPreview}
      onSave={save}
      onCancel={onCancel}
    />
  )
}
