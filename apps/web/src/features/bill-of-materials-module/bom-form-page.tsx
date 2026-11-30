import { useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { AsyncCombobox, type AsyncComboboxCopy, type AsyncOptionsSource } from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import {
  useCreateBom,
  useGetBom,
  useGetOrganization,
  useListAssemblyCostTypes,
  useUpdateBom,
} from "@/api"
import type { GetBom200Data } from "@/api/model"
import { useAsyncComboboxCopy } from "@/features/lib/options/use-async-combobox-copy"
import { fetchItemUnits, useItemSource } from "@/features/purchase-order-module/purchase-order-api"
import { useResourceAbilities } from "../lib/permissions/use-resource-abilities"
import { currencyDigits, fromMinorUnits, isValidQty, isValidScrap, toMinorUnits } from "./lib/money"

type LineDraft = { itemId: string; unitId: string; quantity: string; scrapPercent: string }
type CostDraft = { costTypeId: string; description: string; quantity: string; rate: string; amount: string; scalesWithQty: boolean }

const blankLine = (): LineDraft => ({ itemId: "", unitId: "", quantity: "1", scrapPercent: "0" })
const blankCost = (): CostDraft => ({ costTypeId: "", description: "", quantity: "", rate: "", amount: "", scalesWithQty: true })

export function BomFormPage({ orgId, bomId, onSaved, onCancel }: { orgId: string; bomId?: string; onSaved: (id: string) => void; onCancel: () => void }) {
  const existing = useGetBom(orgId, bomId ?? "", { query: { enabled: Boolean(bomId) } })
  if (bomId && !existing.data?.data) return null
  return (
    <BomFormInner
      key={bomId ?? "new"}
      orgId={orgId}
      bomId={bomId}
      initial={existing.data?.data ?? null}
      onSaved={onSaved}
      onCancel={onCancel}
    />
  )
}

function BomFormInner({ orgId, bomId, initial, onSaved, onCancel }: { orgId: string; bomId?: string; initial: GetBom200Data | null; onSaved: (id: string) => void; onCancel: () => void }) {
  const { t } = useTranslation("bill-of-materials")
  const abilities = useResourceAbilities(orgId, "bill-of-materials")
  const comboboxCopy = useAsyncComboboxCopy()
  const itemSource = useItemSource(orgId)
  const org = useGetOrganization(orgId)
  const digits = useMemo(() => currencyDigits(org.data?.data?.defaultCurrency ?? "USD"), [org.data])
  const costTypes = useListAssemblyCostTypes(orgId, {})
  const costTypeItems = (costTypes.data?.data?.items ?? []).filter((c) => c.isActive)

  const create = useCreateBom()
  const update = useUpdateBom()

  const [header, setHeader] = useState(
    initial
      ? { code: initial.code, name: initial.name, outputItemId: initial.outputItemId, outputUnitId: initial.outputUnitId, outputQty: initial.outputQty, notes: initial.notes ?? "" }
      : { code: "", name: "", outputItemId: "", outputUnitId: "", outputQty: "1", notes: "" }
  )
  const [lines, setLines] = useState<LineDraft[]>(
    initial ? initial.lines.map((l) => ({ itemId: l.itemId, unitId: l.unitId, quantity: l.quantity, scrapPercent: l.scrapPercent })) : [blankLine()]
  )
  const [costLines, setCostLines] = useState<CostDraft[]>(() => {
    if (!initial) return []
    const digitsNow = currencyDigits(org.data?.data?.defaultCurrency ?? "USD")
    return initial.costLines.map((c) => ({
      costTypeId: c.costTypeId,
      description: c.description ?? "",
      quantity: c.quantity ?? "",
      rate: c.rateMinor ? fromMinorUnits(c.rateMinor, digitsNow) : "",
      amount: fromMinorUnits(c.amountMinor, digitsNow),
      scalesWithQty: c.scalesWithQty,
    }))
  })
  const [unitMap, setUnitMap] = useState<Record<string, { value: string; label: string }[]>>({})
  const [error, setError] = useState<string | null>(null)

  const loadUnits = async (itemId: string) => {
    if (!itemId) return []
    if (unitMap[itemId]) return unitMap[itemId]
    const details = await fetchItemUnits(orgId, itemId)
    setUnitMap((m) => ({ ...m, [itemId]: details.units }))
    return details.units
  }

  // Edit mode: load unit choices for the output item and every component once (async, not during render).
  useEffect(() => {
    if (!initial) return
    const ids = [initial.outputItemId, ...initial.lines.map((l) => l.itemId)]
    void Promise.all(ids.map((id) => fetchItemUnits(orgId, id).then((d) => [id, d.units] as const))).then((pairs) =>
      setUnitMap(Object.fromEntries(pairs))
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setLine = (i: number, patch: Partial<LineDraft>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const setCost = (i: number, patch: Partial<CostDraft>) => setCostLines((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)))

  const pending = create.isPending || update.isPending

  const save = async () => {
    setError(null)
    if (!header.code.trim() || !/^[A-Za-z0-9_-]{1,40}$/.test(header.code.trim())) return setError(t("page.invalid"))
    if (!header.name.trim() || !header.outputItemId || !header.outputUnitId || !isValidQty(header.outputQty)) return setError(t("page.invalid"))
    for (const l of lines) {
      if (!l.itemId || !l.unitId || !isValidQty(l.quantity) || Number(l.quantity) <= 0 || !isValidScrap(l.scrapPercent)) return setError(t("page.invalid"))
    }
    const body = {
      code: header.code.trim(),
      name: header.name.trim(),
      outputItemId: header.outputItemId,
      outputUnitId: header.outputUnitId,
      outputQty: header.outputQty.trim(),
      notes: header.notes.trim() || null,
      lines: lines.map((l) => ({ itemId: l.itemId, unitId: l.unitId, quantity: l.quantity.trim(), scrapPercent: l.scrapPercent.trim() })),
      costLines: costLines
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
        }),
    }
    try {
      if (bomId) {
        await update.mutateAsync({ orgId, id: bomId, data: body })
        onSaved(bomId)
      } else {
        const res = await create.mutateAsync({ orgId, data: body })
        onSaved(res.data.id)
      }
    } catch (e) {
      setError(parseApiError(e).message || t("page.invalid"))
    }
  }

  const canWrite = bomId ? abilities.canUpdate : abilities.canCreate

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{bomId ? t("page.edit") : t("page.new")}</h1>
        <p className="text-sm text-muted-foreground">{t("page.description")}</p>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-2">
        <Input value={header.code} onChange={(e) => setHeader({ ...header, code: e.target.value })} placeholder={t("page.code")} aria-label={t("page.code")} disabled={pending} />
        <Input value={header.name} onChange={(e) => setHeader({ ...header, name: e.target.value })} placeholder={t("page.name")} aria-label={t("page.name")} disabled={pending} />
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs text-muted-foreground">{t("page.outputItem")}</label>
          <ItemPicker
            orgId={orgId}
            value={header.outputItemId}
            onChange={(id) => {
              setHeader((h) => ({ ...h, outputItemId: id, outputUnitId: "" }))
              void loadUnits(id).then((units) => {
                setHeader((h) => (h.outputUnitId || h.outputItemId !== id ? h : { ...h, outputUnitId: units[0]?.value ?? "" }))
              })
            }}
            source={itemSource}
            copy={comboboxCopy}
            placeholder={t("page.outputItem")}
            disabled={pending}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">{t("page.unit")}</label>
          <select
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            value={header.outputUnitId}
            onChange={(e) => setHeader({ ...header, outputUnitId: e.target.value })}
            disabled={pending}
          >
            <option value="">{t("page.unit")}</option>
            {(unitMap[header.outputItemId] ?? []).map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
          </select>
        </div>
        <Input value={header.outputQty} onChange={(e) => setHeader({ ...header, outputQty: e.target.value })} placeholder={t("page.outputQty")} aria-label={t("page.outputQty")} disabled={pending} />
        <div className="sm:col-span-2">
          <Input value={header.notes} onChange={(e) => setHeader({ ...header, notes: e.target.value })} placeholder={t("page.notes")} aria-label={t("page.notes")} disabled={pending} />
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-md border p-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">{t("page.components")}</h2>
          <Button size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, blankLine()])} disabled={pending}>
            {t("page.addComponent")}
          </Button>
        </div>
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-12">
            <div className="col-span-2 sm:col-span-5">
              <ItemPicker
                orgId={orgId}
                value={l.itemId}
                onChange={(id) => {
                  setLine(i, { itemId: id, unitId: "" })
                  void loadUnits(id)
                }}
                source={itemSource}
                copy={comboboxCopy}
                placeholder={t("page.component")}
                disabled={pending}
              />
            </div>
            <select
              className="h-9 rounded-md border bg-background px-2 text-sm sm:col-span-2"
              value={l.unitId}
              onChange={(e) => setLine(i, { unitId: e.target.value })}
              disabled={pending}
              aria-label={t("page.unit")}
            >
              <option value="">{t("page.unit")}</option>
              {(unitMap[l.itemId] ?? []).map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
            <Input className="sm:col-span-2" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} placeholder={t("page.quantity")} aria-label={t("page.quantity")} disabled={pending} />
            <Input className="sm:col-span-2" value={l.scrapPercent} onChange={(e) => setLine(i, { scrapPercent: e.target.value })} placeholder={t("page.scrap")} aria-label={t("page.scrap")} disabled={pending} />
            <Button size="sm" variant="outline" className="sm:col-span-1" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} disabled={pending || lines.length === 1}>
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
            <Input className="sm:col-span-3" value={c.description} onChange={(e) => setCost(i, { description: e.target.value })} placeholder={t("page.descriptionField")} disabled={pending} />
            <Input className="sm:col-span-2" value={c.quantity} onChange={(e) => setCost(i, { quantity: e.target.value })} placeholder={t("page.quantity")} disabled={pending} />
            <Input className="sm:col-span-2" value={c.rate} onChange={(e) => setCost(i, { rate: e.target.value })} placeholder={t("page.rate")} disabled={pending} />
            <Input className="sm:col-span-1" value={c.amount} onChange={(e) => setCost(i, { amount: e.target.value })} placeholder={t("page.amount")} disabled={pending} />
            <label className="flex items-center gap-1 text-xs text-muted-foreground sm:col-span-1">
              <input type="checkbox" checked={c.scalesWithQty} onChange={(e) => setCost(i, { scalesWithQty: e.target.checked })} />
              {t("page.scalesWithQty")}
            </label>
            <Button size="sm" variant="outline" className="sm:col-span-1" onClick={() => setCostLines((cs) => cs.filter((_, j) => j !== i))} disabled={pending}>
              ×
            </Button>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        {canWrite ? (
          <Button loading={pending} onClick={save}>
            {pending ? t("page.saving") : t("page.save")}
          </Button>
        ) : null}
        <Button variant="outline" onClick={onCancel}>
          {t("page.cancel")}
        </Button>
      </div>
    </div>
  )
}

function ItemPicker({
  value,
  onChange,
  source,
  copy,
  placeholder,
  disabled,
}: {
  orgId: string
  value: string
  onChange: (id: string) => void
  source: AsyncOptionsSource
  copy: AsyncComboboxCopy
  placeholder: string
  disabled?: boolean
}) {
  return <AsyncCombobox value={value || null} onValueChange={(v) => onChange(v ?? "")} source={source} copy={copy} placeholder={placeholder} disabled={disabled} />
}
