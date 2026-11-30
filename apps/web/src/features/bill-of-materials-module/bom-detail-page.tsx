import { useState } from "react"
import { useNavigate } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { useQueryClient } from "@tanstack/react-query"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import {
  getListBomsQueryKey,
  useActivateBom,
  useBomAvailability,
  useDeactivateBom,
  useDeleteBom,
  useEstimateBom,
  useGetBom,
  useGetOrganization,
  useSetBomDefault,
} from "@/api"
import { useWarehouseOptions } from "@/features/purchase-order-module/purchase-order-api"
import { useResourceAbilities } from "../lib/permissions/use-resource-abilities"
import { currencyDigits, fromMinorUnits } from "./lib/money"

export function BomDetailPage({ orgId, bomId }: { orgId: string; bomId: string }) {
  const { t } = useTranslation("bill-of-materials")
  const abilities = useResourceAbilities(orgId, "bill-of-materials")
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const org = useGetOrganization(orgId)
  const digits = currencyDigits(org.data?.data?.defaultCurrency ?? "USD")

  const bom = useGetBom(orgId, bomId)
  const data = bom.data?.data

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: getListBomsQueryKey(orgId) })
    void bom.refetch()
  }
  const activate = useActivateBom({ mutation: { onSuccess: invalidate } })
  const deactivate = useDeactivateBom({ mutation: { onSuccess: invalidate } })
  const setDefault = useSetBomDefault({ mutation: { onSuccess: invalidate } })
  const del = useDeleteBom({
    mutation: { onSuccess: () => navigate({ to: "/organization/$orgId/boms", params: { orgId } }) },
  })

  const [error, setError] = useState<string | null>(null)
  const act = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  const [estimateQty, setEstimateQty] = useState("")
  const estimate = useEstimateBom(orgId, bomId, { qty: estimateQty || undefined }, { query: { enabled: Boolean(data?.isActive) } })
  const { options: warehouseOptions } = useWarehouseOptions(orgId)
  const [warehouseId, setWarehouseId] = useState("")
  const effectiveWarehouse = warehouseId || warehouseOptions[0]?.value || ""
  const availability = useBomAvailability(
    orgId,
    bomId,
    { warehouseId: effectiveWarehouse },
    { query: { enabled: Boolean(effectiveWarehouse) } }
  )

  if (bom.isLoading || !data) return <p className="text-sm text-muted-foreground">{t("page.saving")}</p>
  const money = (minor: string | null) => (minor === null ? "—" : fromMinorUnits(minor, digits))
  const est = estimate.data?.data
  const av = availability.data?.data

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            {data.code} · {data.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("page.outputItem")}: {data.outputItemName ?? data.outputItemId} · {t("page.outputQty")}: {data.outputQty} {data.outputUnitSymbol ?? ""} ·{" "}
            {data.isDefault ? t("page.default") : data.isActive ? t("page.active") : t("page.inactive")}
          </p>
          {data.notes ? <p className="text-sm text-muted-foreground">{data.notes}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {abilities.canUpdate ? (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate({ to: "/organization/$orgId/boms/edit/$bomId", params: { orgId, bomId } })}
              >
                {t("page.edit")}
              </Button>
              {data.isActive && !data.isDefault ? (
                <Button size="sm" variant="outline" onClick={() => act(() => setDefault.mutateAsync({ orgId, id: bomId }))}>
                  {t("page.setDefault")}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                onClick={() => act(() => (data.isActive ? deactivate.mutateAsync({ orgId, id: bomId }) : activate.mutateAsync({ orgId, id: bomId })))}
              >
                {data.isActive ? t("page.deactivate") : t("page.activate")}
              </Button>
            </>
          ) : null}
          {abilities.canDelete ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (window.confirm(t("page.deleteConfirm"))) void act(() => del.mutateAsync({ orgId, id: bomId }))
              }}
            >
              {t("page.delete")}
            </Button>
          ) : null}
        </div>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="rounded-md border">
        <h2 className="border-b bg-muted/50 px-3 py-2 text-sm font-medium">{t("page.components")}</h2>
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr>
              {[t("page.component"), t("page.quantity"), t("page.unit"), t("page.scrap")].map((h, i) => (
                <th key={i} className="px-3 py-2 text-start font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.lines.map((l) => (
              <tr key={l.id} className="border-t">
                <td className="px-3 py-2">
                  {l.itemName ?? l.itemId}
                  {!l.itemIsActive ? <span className="ms-2 text-xs text-destructive">{t("page.inactiveItem")}</span> : null}
                </td>
                <td className="px-3 py-2 tabular-nums">{l.quantity}</td>
                <td className="px-3 py-2 text-muted-foreground">{l.unitSymbol ?? ""}</td>
                <td className="px-3 py-2 tabular-nums">{l.scrapPercent}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data.costLines.length > 0 ? (
        <div className="rounded-md border">
          <h2 className="border-b bg-muted/50 px-3 py-2 text-sm font-medium">{t("page.costLines")}</h2>
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                {[t("page.costType"), t("page.descriptionField"), t("page.amount"), t("page.scalesWithQty")].map((h, i) => (
                  <th key={i} className="px-3 py-2 text-start font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.costLines.map((c) => (
                <tr key={c.id} className="border-t">
                  <td className="px-3 py-2">{c.costTypeName ?? c.costTypeId}</td>
                  <td className="px-3 py-2 text-muted-foreground">{c.description ?? "—"}</td>
                  <td className="px-3 py-2 tabular-nums">{money(c.amountMinor)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{c.scalesWithQty ? "✓" : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="rounded-md border p-3">
        <h2 className="mb-2 text-sm font-medium">{t("page.estimatePanel")}</h2>
        <p className="mb-2 text-xs text-muted-foreground">{t("page.estimateNote")}</p>
        <div className="mb-2 flex items-center gap-2">
          <Input className="w-32" value={estimateQty} onChange={(e) => setEstimateQty(e.target.value)} placeholder={data.outputQty} aria-label={t("page.outputQty")} />
        </div>
        {est ? (
          <table className="w-full text-sm">
            <tbody>
              {est.lines.map((l) => (
                <tr key={l.itemId} className="border-t">
                  <td className="px-2 py-1">{l.itemName ?? l.itemId}</td>
                  <td className="px-2 py-1 tabular-nums">
                    {l.consumedQty} {l.unitSymbol ?? ""}
                  </td>
                  <td className="px-2 py-1 text-end tabular-nums">{money(l.lineTotalMinor)}</td>
                </tr>
              ))}
              <tr className="border-t font-medium">
                <td className="px-2 py-1">{t("page.componentsTotal")}</td>
                <td></td>
                <td className="px-2 py-1 text-end tabular-nums">{money(est.componentsTotalMinor)}</td>
              </tr>
              <tr className="border-t">
                <td className="px-2 py-1">{t("page.costsTotal")}</td>
                <td></td>
                <td className="px-2 py-1 text-end tabular-nums">{money(est.costsTotalMinor)}</td>
              </tr>
              <tr className="border-t font-medium">
                <td className="px-2 py-1">{t("page.total")}</td>
                <td className="px-2 py-1 text-xs text-muted-foreground">
                  {money(est.perOutputUnitMinor)} {t("page.perUnit")}
                </td>
                <td className="px-2 py-1 text-end tabular-nums">
                  {money(est.totalMinor)} {est.currency}
                </td>
              </tr>
            </tbody>
          </table>
        ) : null}
      </div>

      <div className="rounded-md border p-3">
        <h2 className="mb-2 text-sm font-medium">{t("page.availability")}</h2>
        <div className="mb-2 flex items-center gap-2">
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={effectiveWarehouse}
            onChange={(e) => setWarehouseId(e.target.value)}
            aria-label={t("page.warehouse")}
          >
            {warehouseOptions.map((w) => (
              <option key={w.value} value={w.value}>
                {w.label}
              </option>
            ))}
          </select>
          {av ? (
            <span className="text-sm">
              {t("page.maxBuildable")}: <span className="font-medium tabular-nums">{av.maxBuildableQty}</span>
              {av.limitingItemName ? (
                <span className="ms-2 text-xs text-muted-foreground">
                  {t("page.limitingItem")}: {av.limitingItemName}
                </span>
              ) : null}
            </span>
          ) : null}
        </div>
        {av ? (
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                {[t("page.component"), t("page.available"), t("page.needed")].map((h, i) => (
                  <th key={i} className="px-2 py-1 text-start font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {av.lines.map((l) => (
                <tr key={l.itemId} className="border-t">
                  <td className="px-2 py-1">{l.itemName ?? l.itemId}</td>
                  <td className="px-2 py-1 tabular-nums">{l.availableBaseQty}</td>
                  <td className="px-2 py-1 tabular-nums">{l.neededPerOutputBaseUnit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>
    </div>
  )
}
