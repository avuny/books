import { useState } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import { useListAssemblyOrders } from "@/api"
import { useResourceAbilities } from "../lib/permissions/use-resource-abilities"
import { statusLabel } from "./lib/labels"

const STATUSES = ["DRAFT", "POSTED", "REVERSED", "CANCELLED"] as const

export function AssemblyOrdersPage({ orgId }: { orgId: string }) {
  const { t } = useTranslation("assembly-order")
  const navigate = useNavigate()
  const abilities = useResourceAbilities(orgId, "assembly-order")

  const [status, setStatus] = useState<string>("")
  const [search, setSearch] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")

  const params = {
    status: (status || undefined) as (typeof STATUSES)[number] | undefined,
    search: search || undefined,
    from: from || undefined,
    to: to || undefined,
  }
  const list = useListAssemblyOrders(orgId, params)
  const items = list.data?.data?.items ?? []
  const total = list.data?.data?.total ?? 0

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{t("page.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("page.description")}</p>
        </div>
        {abilities.canCreate ? (
          <Button onClick={() => navigate({ to: "/organization/$orgId/assembly-orders/new", params: { orgId } })}>
            {t("page.new")}
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Input
          className="w-56"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("page.search")}
          aria-label={t("page.search")}
        />
        <select
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label={t("page.status")}
        >
          <option value="">{t("page.allStatuses")}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {statusLabel(t, s)}
            </option>
          ))}
        </select>
        <Input
          className="w-40"
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          aria-label={t("page.date")}
        />
        <Input
          className="w-40"
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          aria-label={t("page.date")}
        />
      </div>

      <div className="overflow-x-auto rounded-md border" tabIndex={0} role="region" aria-label={t("page.title")}>
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {[t("page.number"), t("page.date"), t("page.outputItem"), t("page.outputQty"), t("page.warehouse"), t("page.totalCost"), t("page.status")].map(
                (h, i) => (
                  <th key={i} className="px-3 py-2 text-start font-medium">
                    {h}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {items.map((row) => (
              <tr key={row.id} className="border-t">
                <td className="px-3 py-2 font-medium">
                  <Link
                    to="/organization/$orgId/assembly-orders/$orderId"
                    params={{ orgId, orderId: row.id }}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {row.number}
                  </Link>
                </td>
                <td className="px-3 py-2 tabular-nums">{row.assemblyDate}</td>
                <td className="px-3 py-2 text-muted-foreground">{row.outputItemName ?? row.outputItemId ?? "—"}</td>
                <td className="px-3 py-2 tabular-nums">{row.outputQty ?? "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">{row.warehouseName ?? row.warehouseId}</td>
                <td className="px-3 py-2 tabular-nums">{row.totalCostMinor === null ? "—" : row.totalCostMinor}</td>
                <td className="px-3 py-2 text-muted-foreground">{statusLabel(t, row.status)}</td>
              </tr>
            ))}
            {items.length === 0 ? (
              <tr className="border-t">
                <td className="px-3 py-6 text-center text-muted-foreground" colSpan={7}>
                  {list.isLoading ? t("page.saving") : t("page.empty")}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">{t("page.totalCount", { count: total })}</p>
    </div>
  )
}
