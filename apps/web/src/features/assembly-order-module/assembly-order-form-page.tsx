import { useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { AsyncCombobox, type AsyncComboboxCopy, type AsyncOptionsSource } from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import {
  useCreateAssemblyOrder,
  useGetAssemblyOrder,
  useGetOrganization,
  useListAssemblyCostTypes,
  useListBoms,
  useListWarehouseLocations,
  useListWarehouses,
  usePreviewAssemblyOrder,
  useUpdateAssemblyOrder,
} from "@/api"
import { useAsyncComboboxCopy } from "@/features/lib/options/use-async-combobox-copy"
import { fetchItemUnits, useItemSource } from "@/features/purchase-order-module/purchase-order-api"
import { useResourceAbilities } from "../lib/permissions/use-resource-abilities"
import { currencyDigits, fromMinorUnits, isValidQty, toMinorUnits } from "./lib/money"

type ComponentDraft = { itemId: string; fromLocationId: string; unitId: string; quantity: string }
type CostDraft = { costTypeId: string; description: string; quantity: string; rate: string; amount: string; scalesWithQty: boolean }

const blankComponent = (): ComponentDraft => ({ itemId: "", fromLocationId: "", unitId: "", quantity: "" })
const blankCost = (): CostDraft => ({ costTypeId: "", description: "", quantity: "", rate: "", amount: "", scalesWithQty: false })
const today = () => new Date().toISOString().slice(0, 10)

export function AssemblyOrderFormPage({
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
  const existing = useGetAssemblyOrder(orgId, sourceId ?? "", { query: { enabled: Boolean(sourceId) } })
  if (sourceId && !existing.data?.data) return null
  return (
    <AssemblyOrderFormInner
      key={sourceId ?? "new"}
      orgId={orgId}
      orderId={orderId}
      initial={existing.data?.data ?? null}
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
  initial: import("@/api/model").GetAssemblyOrder200Data | null
  onSaved: (id: string) => void
  onCancel: () => void
}) {
  const { t } = useTranslation("assembly-order")
  const abilities = useResourceAbilities(orgId, "assembly-order")
  const comboboxCopy: AsyncComboboxCopy = useAsyncComboboxCopy()
  const itemSource: AsyncOptionsSource = useItemSource(orgId)
  const org = useGetOrganization(orgId)
  const digits = useMemo(() => currencyDigits(org.data?.data?.defaultCurrency ?? "USD"), [org.data])
  const warehouses = useListWarehouses(orgId, { pageSize: 100 })
  const warehouseOptions = (warehouses.data?.data?.items ?? []).filter((w) => w.isActive)

  const [warehouseId, setWarehouseId] = useState(initial?.warehouseId ?? warehouseOptions[0]?.id ?? "")
  const locations = useListWarehouseLocations(orgId, { warehouseId: warehouseId || undefined, isStockable: "true" as never, pageSize: 100 })
  const locationOptions = locations.data?.data?.items ?? []

  const [assemblyDate, setAssemblyDate] = useState(initial?.assemblyDate ?? today())
  const [bomId, setBomId] = useState(initial?.bomId ?? "")
  const [notes, setNotes] = useState(initial?.notes ?? "")
  const [output, setOutput] = useState({
    itemId: initial?.outputs[0]?.itemId ?? "",
    unitId: initial?.outputs[0]?.unitId ?? "",
    quantity: initial?.outputs[0]?.quantity ?? "1",
    toLocationId: initial?.outputs[0]?.toLocationId ?? "",
    batchNumber: initial?.outputs[0]?.batchNumber ?? "",
    expiresOn: initial?.outputs[0]?.expiresOn ?? "",
  })
  const [components, setComponents] = useState<ComponentDraft[]>(
    initial
      ? initial.components.map((c) => ({ itemId: c.itemId, fromLocationId: c.fromLocationId, unitId: c.unitId, quantity: c.quantity }))
      : [blankComponent()]
  )
  const [costLines, setCostLines] = useState<CostDraft[]>(() =>
    initial
      ? initial.costLines.map((c) => ({
          costTypeId: c.costTypeId,
          description: c.description ?? "",
          quantity: c.quantity ?? "",
          rate: c.rateMinor ? fromMinorUnits(c.rateMinor, currencyDigits(org.data?.data?.defaultCurrency ?? "USD")) : "",
          amount: fromMinorUnits(c.amountMinor, currencyDigits(org.data?.data?.defaultCurrency ?? "USD")),
          scalesWithQty: c.scalesWithQty,
        }))
      : []
  )

  const costTypes = useListAssemblyCostTypes(orgId, {})
  const costTypeItems = (costTypes.data?.data?.items ?? []).filter((c) => c.isActive)
  const boms = useListBoms(orgId, { outputItemId: output.itemId || undefined, active: "true" as never })
  const bomOptions = boms.data?.data?.items ?? []

  const [unitMap, setUnitMap] = useState<Record<string, { value: string; label: string }[]>>({})
  const loadUnits = async (itemId: string) => {
    if (!itemId) return []
    if (unitMap[itemId]) return unitMap[itemId]
    const details = await fetchItemUnits(orgId, itemId)
    setUnitMap((m) => ({ ...m, [itemId]: details.units }))
    return details.units
  }

  useEffect(() => {
    if (!initial) return
    const ids = [initial.outputs[0]?.itemId, ...initial.components.map((c) => c.itemId)].filter((id): id is string => Boolean(id))
    void Promise.all(ids.map((id) => fetchItemUnits(orgId, id).then((d) => [id, d.units] as const))).then((pairs) =>
      setUnitMap(Object.fromEntries(pairs))
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const create = useCreateAssemblyOrder()
  const update = useUpdateAssemblyOrder()
  const previewMutation = usePreviewAssemblyOrder()
  const [preview, setPreview] = useState<import("@/api/model").PreviewAssemblyOrder200Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pending = create.isPending || update.isPending || previewMutation.isPending

  const setComponent = (i: number, patch: Partial<ComponentDraft>) =>
    setComponents((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const setCost = (i: number, patch: Partial<CostDraft>) => setCostLines((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)))

  const body = () => {
    if (!warehouseId || !assemblyDate) return null
    if (!output.itemId || !output.unitId || !output.toLocationId || !isValidQty(output.quantity)) return null
    const rows = components.filter((c) => c.itemId && c.fromLocationId && c.unitId)
    for (const c of rows) if (c.quantity.trim() && !isValidQty(c.quantity)) return null
    const costs = costLines
      .filter((c) => c.costTypeId)
      .map((c) => {
        const amountMinor = toMinorUnits(c.amount || "0", digits)
        const rateMinor = c.rate.trim() ? toMinorUnits(c.rate, digits) : null
        if (amountMinor === null || (c.rate.trim() && rateMinor === null)) throw new Error("invalid")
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
      warehouseId,
      assemblyDate,
      bomId: bomId || null,
      notes: notes.trim() || null,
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

  const canWrite = orderId ? abilities.canUpdate : abilities.canCreate

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{orderId ? t("page.edit") : t("page.new")}</h1>
        <p className="text-sm text-muted-foreground">{t("page.description")}</p>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("page.warehouse")}
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
            disabled={pending}
          >
            <option value="">{t("page.warehouse")}</option>
            {warehouseOptions.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("page.date")}
          <Input type="date" value={assemblyDate} onChange={(e) => setAssemblyDate(e.target.value)} disabled={pending} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("page.bom")}
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={bomId}
            onChange={(e) => setBomId(e.target.value)}
            disabled={pending || !output.itemId}
          >
            <option value="">{t("page.bom")}</option>
            {bomOptions.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("page.notes")}
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} disabled={pending} />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-6">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs text-muted-foreground">{t("page.outputItem")}</label>
          <AsyncCombobox
            value={output.itemId || null}
            onValueChange={(v) => {
              const id = v ?? ""
              setOutput((o) => ({ ...o, itemId: id, unitId: "" }))
              void loadUnits(id).then((units) =>
                setOutput((o) => (o.unitId || o.itemId !== id ? o : { ...o, unitId: units[0]?.value ?? "" }))
              )
            }}
            source={itemSource}
            copy={comboboxCopy}
            placeholder={t("page.outputItem")}
            disabled={pending}
          />
        </div>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("page.unit")}
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={output.unitId}
            onChange={(e) => setOutput({ ...output, unitId: e.target.value })}
            disabled={pending}
          >
            <option value="">{t("page.unit")}</option>
            {(unitMap[output.itemId] ?? []).map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("page.outputQty")}
          <Input value={output.quantity} onChange={(e) => setOutput({ ...output, quantity: e.target.value })} disabled={pending} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("page.location")}
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={output.toLocationId}
            onChange={(e) => setOutput({ ...output, toLocationId: e.target.value })}
            disabled={pending}
          >
            <option value="">{t("page.location")}</option>
            {locationOptions.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("page.batch")}
          <Input value={output.batchNumber} onChange={(e) => setOutput({ ...output, batchNumber: e.target.value })} placeholder={t("page.autoBatch")} disabled={pending} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("page.expiry")}
          <Input type="date" value={output.expiresOn} onChange={(e) => setOutput({ ...output, expiresOn: e.target.value })} disabled={pending} />
        </label>
      </div>

      <div className="flex flex-col gap-2 rounded-md border p-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">{t("page.components")}</h2>
          <Button size="sm" variant="outline" onClick={() => setComponents((cs) => [...cs, blankComponent()])} disabled={pending}>
            {t("page.addComponent")}
          </Button>
        </div>
        {components.map((c, i) => (
          <div key={i} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-12">
            <div className="col-span-2 sm:col-span-4">
              <AsyncCombobox
                value={c.itemId || null}
                onValueChange={(v) => {
                  setComponent(i, { itemId: v ?? "", unitId: "" })
                  void loadUnits(v ?? "")
                }}
                source={itemSource}
                copy={comboboxCopy}
                placeholder={t("page.component")}
                disabled={pending}
              />
            </div>
            <select
              className="h-9 rounded-md border bg-background px-2 text-sm sm:col-span-3"
              value={c.fromLocationId}
              onChange={(e) => setComponent(i, { fromLocationId: e.target.value })}
              disabled={pending}
              aria-label={t("page.location")}
            >
              <option value="">{t("page.location")}</option>
              {locationOptions.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            <select
              className="h-9 rounded-md border bg-background px-2 text-sm sm:col-span-2"
              value={c.unitId}
              onChange={(e) => setComponent(i, { unitId: e.target.value })}
              disabled={pending}
              aria-label={t("page.unit")}
            >
              <option value="">{t("page.unit")}</option>
              {(unitMap[c.itemId] ?? []).map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
            <Input
              className="sm:col-span-2"
              value={c.quantity}
              onChange={(e) => setComponent(i, { quantity: e.target.value })}
              placeholder={t("page.plannedQuantity")}
              aria-label={t("page.quantity")}
              disabled={pending}
            />
            <Button
              size="sm"
              variant="outline"
              className="sm:col-span-1"
              onClick={() => setComponents((cs) => cs.filter((_, j) => j !== i))}
              disabled={pending || components.length === 1}
            >
              ×
            </Button>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2 rounded-md border p-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">{t("page.costLines")}</h2>
          <Button size="sm" variant="outline" onClick={() => setCostLines((cs) => [...cs, blankCost()])} disabled={pending}>
            {t("page.addCostLine")}
          </Button>
        </div>
        {costLines.map((c, i) => (
          <div key={i} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-12">
            <select
              className="h-9 rounded-md border bg-background px-2 text-sm sm:col-span-3"
              value={c.costTypeId}
              onChange={(e) => setCost(i, { costTypeId: e.target.value })}
              disabled={pending}
              aria-label={t("page.costType")}
            >
              <option value="">{t("page.costType")}</option>
              {costTypeItems.map((ct) => (
                <option key={ct.id} value={ct.id}>
                  {ct.name}
                </option>
              ))}
            </select>
            <Input className="sm:col-span-3" value={c.description} onChange={(e) => setCost(i, { description: e.target.value })} placeholder={t("page.description")} disabled={pending} />
            <Input className="sm:col-span-2" value={c.quantity} onChange={(e) => setCost(i, { quantity: e.target.value })} placeholder={t("page.quantity")} disabled={pending} />
            <Input className="sm:col-span-2" value={c.rate} onChange={(e) => setCost(i, { rate: e.target.value })} placeholder={t("page.rate")} disabled={pending} />
            <Input className="sm:col-span-1" value={c.amount} onChange={(e) => setCost(i, { amount: e.target.value })} placeholder={t("page.amount")} disabled={pending} />
            <label className="flex items-center gap-1 text-xs text-muted-foreground sm:col-span-1">
              <input type="checkbox" checked={c.scalesWithQty} onChange={(e) => setCost(i, { scalesWithQty: e.target.checked })} />
              ×
            </label>
          </div>
        ))}
      </div>

      {preview ? (
        <div className="flex flex-col gap-2 rounded-md border p-3 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">{t("page.preview")}</h2>
            <p className="text-xs text-muted-foreground">{t("page.estimateNote")}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">{t("page.materialCost")}</p>
              <p className="tabular-nums">{preview.estimatedMaterialCostMinor}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{t("page.additionalCost")}</p>
              <p className="tabular-nums">{preview.estimatedAdditionalCostMinor}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{t("page.totalCost")}</p>
              <p className="tabular-nums">{preview.estimatedTotalCostMinor}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{t("page.available")}</p>
              <p className="tabular-nums">
                {preview.components.filter((c) => c.isAvailable).length}/{preview.components.length}
              </p>
            </div>
          </div>
          {preview.warnings.map((w, i) => (
            <p key={i} className="text-xs text-amber-600">
              {w}
            </p>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={runPreview} disabled={pending}>
          {t("page.preview")}
        </Button>
        {canWrite ? (
          <Button loading={create.isPending || update.isPending} onClick={save}>
            {pending ? t("page.saving") : orderId ? t("page.save") : t("page.saveDraft")}
          </Button>
        ) : null}
        <Button variant="outline" onClick={onCancel}>
          {t("page.cancelOrder")}
        </Button>
      </div>
    </div>
  )
}
