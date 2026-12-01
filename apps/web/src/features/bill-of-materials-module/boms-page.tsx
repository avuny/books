import { useState } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { useQueryClient } from "@tanstack/react-query"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import {
  getListBomsQueryKey,
  useActivateBom,
  useDeactivateBom,
  useDeleteBom,
  useListBoms,
  useSetBomDefault,
} from "@/api"
import { useResourceAbilities } from "../lib/permissions/use-resource-abilities"

export function BomsPage({ orgId }: { orgId: string }) {
  const { t } = useTranslation("bill-of-materials")
  const navigate = useNavigate()
  const abilities = useResourceAbilities(orgId, "bill-of-materials")
  const queryClient = useQueryClient()

  const [showInactive, setShowInactive] = useState(false)
  const [search, setSearch] = useState("")
  const list = useListBoms(orgId, {
    active: showInactive ? undefined : ("true" as const),
    search: search || undefined,
  })
  const items = list.data?.data?.items ?? []

  const invalidate = () => queryClient.invalidateQueries({ queryKey: getListBomsQueryKey(orgId) })
  const activate = useActivateBom({ mutation: { onSuccess: invalidate } })
  const deactivate = useDeactivateBom({ mutation: { onSuccess: invalidate } })
  const setDefault = useSetBomDefault({ mutation: { onSuccess: invalidate } })
  const del = useDeleteBom({ mutation: { onSuccess: invalidate } })

  const [error, setError] = useState<string | null>(null)
  const act = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{t("page.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("page.description")}</p>
        </div>
        {abilities.canCreate ? (
          <Button onClick={() => navigate({ to: "/organization/$orgId/boms/new", params: { orgId } })}>{t("page.new")}</Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Input
          className="w-64"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("page.search")}
          aria-label={t("page.search")}
        />
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          {t("page.showInactive")}
        </label>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {[t("page.code"), t("page.name"), t("page.outputItem"), t("page.outputQty"), t("page.lineCount"), t("page.status"), ""].map((h, i) => (
                <th key={i} className="px-3 py-2 text-start font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((row) => (
              <tr key={row.id} className="border-t">
                <td className="px-3 py-2 font-medium">
                  <Link
                    to="/organization/$orgId/boms/$bomId"
                    params={{ orgId, bomId: row.id }}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {row.code}
                  </Link>
                </td>
                <td className="px-3 py-2">{row.name}</td>
                <td className="px-3 py-2 text-muted-foreground">{row.outputItemName ?? row.outputItemId}</td>
                <td className="px-3 py-2 tabular-nums">
                  {row.outputQty} {row.outputUnitSymbol ?? ""}
                </td>
                <td className="px-3 py-2 tabular-nums">{row.lineCount}</td>
                <td className="px-3 py-2 text-muted-foreground">
                  {row.isDefault ? t("page.default") : row.isActive ? t("page.active") : t("page.inactive")}
                </td>
                <td className="flex flex-wrap gap-2 px-3 py-2">
                  {abilities.canUpdate ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate({ to: "/organization/$orgId/boms/edit/$bomId", params: { orgId, bomId: row.id } })}
                      >
                        {t("page.edit")}
                      </Button>
                      {row.isActive && !row.isDefault ? (
                        <Button size="sm" variant="outline" onClick={() => act(() => setDefault.mutateAsync({ orgId, id: row.id }))}>
                          {t("page.setDefault")}
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          act(() =>
                            row.isActive ? deactivate.mutateAsync({ orgId, id: row.id }) : activate.mutateAsync({ orgId, id: row.id })
                          )
                        }
                      >
                        {row.isActive ? t("page.deactivate") : t("page.activate")}
                      </Button>
                    </>
                  ) : null}
                  {abilities.canDelete ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (window.confirm(t("page.deleteConfirm"))) void act(() => del.mutateAsync({ orgId, id: row.id }))
                      }}
                    >
                      {t("page.delete")}
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
            {items.length === 0 ? (
              <tr className="border-t">
                <td className="px-3 py-6 text-center text-muted-foreground" colSpan={7}>
                  {t("page.empty")}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  )
}
