import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useQueryClient } from "@tanstack/react-query"
import { ASSEMBLY_COST_KINDS, type AssemblyCostKind } from "@avuny/contracts"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import {
  getListAssemblyCostTypesQueryKey,
  useCreateAssemblyCostType,
  useDeleteAssemblyCostType,
  useGetOrganization,
  useListAssemblyCostTypes,
  useUpdateAssemblyCostType,
} from "@/api"
import { useResourceAbilities } from "../lib/permissions/use-resource-abilities"
import { currencyDigits, fromMinorUnits, toMinorUnits } from "./lib/money-input"

type Draft = {
  id: string | null
  name: string
  kind: AssemblyCostKind
  rate: string
  unitLabel: string
  notes: string
}

const EMPTY: Draft = { id: null, name: "", kind: "LABOR", rate: "", unitLabel: "", notes: "" }

export function AssemblyCostTypesPage({ orgId }: { orgId: string }) {
  const { t } = useTranslation("assembly-cost-type")
  const abilities = useResourceAbilities(orgId, "assembly-cost-type")
  const queryClient = useQueryClient()
  const org = useGetOrganization(orgId)
  const digits = currencyDigits(org.data?.data?.defaultCurrency ?? "USD")

  const [showInactive, setShowInactive] = useState(false)
  const [search, setSearch] = useState("")
  const list = useListAssemblyCostTypes(orgId, {
    includeInactive: showInactive ? ("true" as const) : undefined,
    search: search || undefined,
  })
  const items = list.data?.data?.items ?? []

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: getListAssemblyCostTypesQueryKey(orgId) })
  const create = useCreateAssemblyCostType({ mutation: { onSuccess: invalidate } })
  const update = useUpdateAssemblyCostType({ mutation: { onSuccess: invalidate } })
  const del = useDeleteAssemblyCostType({ mutation: { onSuccess: invalidate } })

  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    if (!draft) return
    setError(null)
    const rateMinor = draft.rate.trim() === "" ? null : toMinorUnits(draft.rate, digits)
    if (!draft.name.trim() || (draft.rate.trim() !== "" && rateMinor === null)) {
      return setError(t("page.invalid"))
    }
    const data = {
      name: draft.name.trim(),
      kind: draft.kind,
      defaultRateMinor: rateMinor,
      unitLabel: draft.unitLabel.trim() || null,
      notes: draft.notes.trim() || null,
    }
    try {
      if (draft.id) await update.mutateAsync({ orgId, id: draft.id, data })
      else await create.mutateAsync({ orgId, data })
      setDraft(null)
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  const toggle = async (row: { id: string; isActive: boolean }) => {
    setError(null)
    try {
      await update.mutateAsync({ orgId, id: row.id, data: { isActive: !row.isActive } })
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  const remove = async (id: string) => {
    setError(null)
    if (!window.confirm(t("page.deleteConfirm"))) return
    try {
      await del.mutateAsync({ orgId, id })
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  const canEdit = abilities.canCreate || abilities.canUpdate || abilities.canDelete

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{t("page.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("page.description")}</p>
        </div>
        {abilities.canCreate ? <Button onClick={() => setDraft(EMPTY)}>{t("page.new")}</Button> : null}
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

      {draft ? (
        <div className="flex flex-wrap items-end gap-2 rounded-md border p-3">
          <Input
            className="w-56"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            placeholder={t("page.name")}
            aria-label={t("page.name")}
          />
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={draft.kind}
            onChange={(e) => setDraft({ ...draft, kind: e.target.value as AssemblyCostKind })}
            aria-label={t("page.kind")}
          >
            {ASSEMBLY_COST_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`labels.kind.${k}`)}
              </option>
            ))}
          </select>
          <Input
            className="w-28"
            value={draft.rate}
            onChange={(e) => setDraft({ ...draft, rate: e.target.value })}
            placeholder={t("page.rate")}
            aria-label={t("page.rate")}
          />
          <Input
            className="w-28"
            value={draft.unitLabel}
            onChange={(e) => setDraft({ ...draft, unitLabel: e.target.value })}
            placeholder={t("page.unitLabelPlaceholder")}
            aria-label={t("page.unitLabel")}
          />
          <Input
            className="w-56"
            value={draft.notes}
            onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
            placeholder={t("page.notes")}
            aria-label={t("page.notes")}
          />
          <Button loading={create.isPending || update.isPending} onClick={save}>
            {create.isPending || update.isPending ? t("page.saving") : t("page.save")}
          </Button>
          <Button variant="outline" onClick={() => setDraft(null)}>
            {t("page.cancel")}
          </Button>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {[t("page.name"), t("page.kind"), t("page.rate"), t("page.unitLabel"), t("page.status"), ""].map((h, i) => (
                <th key={i} className="px-3 py-2 text-start font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((row) => (
              <tr key={row.id} className="border-t">
                <td className="px-3 py-2">{row.name}</td>
                <td className="px-3 py-2">{t(`labels.kind.${row.kind}`)}</td>
                <td className="px-3 py-2 tabular-nums">
                  {row.defaultRateMinor ? fromMinorUnits(row.defaultRateMinor, digits) : "—"}
                </td>
                <td className="px-3 py-2 text-muted-foreground">{row.unitLabel ?? "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">
                  {row.isDefault ? t("page.default") : row.isActive ? t("page.active") : t("page.inactive")}
                </td>
                <td className="flex gap-2 px-3 py-2">
                  {canEdit ? (
                    <>
                      {abilities.canUpdate ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setDraft({
                              id: row.id,
                              name: row.name,
                              kind: row.kind,
                              rate: row.defaultRateMinor ? fromMinorUnits(row.defaultRateMinor, digits) : "",
                              unitLabel: row.unitLabel ?? "",
                              notes: row.notes ?? "",
                            })
                          }
                        >
                          {t("page.edit")}
                        </Button>
                      ) : null}
                      {abilities.canUpdate ? (
                        <Button size="sm" variant="outline" onClick={() => toggle(row)}>
                          {row.isActive ? t("page.deactivate") : t("page.activate")}
                        </Button>
                      ) : null}
                      {!row.isDefault && abilities.canDelete ? (
                        <Button size="sm" variant="outline" onClick={() => remove(row.id)}>
                          {t("page.delete")}
                        </Button>
                      ) : null}
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
            {items.length === 0 ? (
              <tr className="border-t">
                <td className="px-3 py-6 text-center text-muted-foreground" colSpan={6}>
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
