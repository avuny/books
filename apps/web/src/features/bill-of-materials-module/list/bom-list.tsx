import { useCallback, useMemo, useState } from "react"
import { Eye, Pencil, Power, Star, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
  ConfirmDialog,
  DataTable,
  DataTableSearch,
  DataTableToolbar,
  useDataTable,
  type RowAction,
} from "@workspace/ui/blocks/data-table"
import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import {
  useActivateBomMutation,
  useBomAbilities,
  useBomList,
  useDeactivateBomMutation,
  useDeleteBomMutation,
  useSetBomDefaultMutation,
} from "../bom-api"
import type { BomDto } from "../types"
import { createBomColumns } from "./bom-columns"
import { BomMobileCard } from "./bom-mobile-card"

type BomListProps = {
  orgId: string
  /** The route decides how to navigate to the bill of materials page. */
  onViewBom: (bomId: string) => void
  /** The route decides where the create form lives. */
  onCreateBom: () => void
  /** The route decides where the edit form lives. */
  onEditBom: (bomId: string) => void
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function BomList({
  orgId,
  onViewBom,
  onCreateBom,
  onEditBom,
}: BomListProps) {
  const { t } = useTranslation("bill-of-materials")

  const [search, setSearch] = useState("")
  const [showInactive, setShowInactive] = useState(false)
  const [bomToDelete, setBomToDelete] = useState<BomDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const { boms, isLoading, error, refetch } = useBomList(orgId, {
    search,
    showInactive,
  })
  const abilities = useBomAbilities(orgId)
  const activateMutation = useActivateBomMutation(orgId)
  const deactivateMutation = useDeactivateBomMutation(orgId)
  const setDefaultMutation = useSetBomDefaultMutation(orgId)
  const deleteMutation = useDeleteBomMutation(orgId)

  const getStatusLabel = useCallback(
    (bom: BomDto) =>
      bom.isDefault
        ? t("status.default")
        : bom.isActive
          ? t("status.active")
          : t("status.inactive"),
    [t]
  )
  const formatOutput = useCallback(
    (bom: BomDto) => `${bom.outputQty} ${bom.outputUnitSymbol ?? ""}`.trim(),
    []
  )

  /* --------------------------------- actions ------------------------------- */
  const act = async (fn: () => Promise<unknown>) => {
    setActionError(null)
    try {
      await fn()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const getActions = useCallback(
    (bom: BomDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" />,
          onSelect: () => onViewBom(bom.id),
        },
      ]
      if (abilities.canUpdate) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" />,
          onSelect: () => onEditBom(bom.id),
        })
        if (bom.isActive && !bom.isDefault) {
          actions.push({
            id: "setDefault",
            label: t("actions.setDefault"),
            icon: <Star className="size-4" />,
            onSelect: () =>
              void act(() =>
                setDefaultMutation.mutateAsync({ orgId, id: bom.id })
              ),
          })
        }
        actions.push({
          id: "toggle",
          label: bom.isActive ? t("actions.deactivate") : t("actions.activate"),
          icon: <Power className="size-4" />,
          onSelect: () =>
            void act(() =>
              bom.isActive
                ? deactivateMutation.mutateAsync({ orgId, id: bom.id })
                : activateMutation.mutateAsync({ orgId, id: bom.id })
            ),
        })
      }
      if (abilities.canDelete) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setBomToDelete(bom),
        })
      }
      return actions
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [
      t,
      onViewBom,
      onEditBom,
      abilities.canUpdate,
      abilities.canDelete,
      setDefaultMutation,
      activateMutation,
      deactivateMutation,
    ]
  )

  /* --------------------------------- columns ------------------------------- */
  const columns = useMemo(
    () =>
      createBomColumns({
        copy: {
          code: t("table.code"),
          name: t("table.name"),
          outputItem: t("table.outputItem"),
          outputQty: t("table.outputQty"),
          lines: t("table.lines"),
          status: t("table.status"),
          actions: t("table.actions"),
          actionsFor: (name) => t("table.actionsFor", { name }),
          getStatusLabel,
          formatOutput,
        },
        getActions,
      }),
    [t, getActions, getStatusLabel, formatOutput]
  )

  const table = useDataTable<BomDto>({
    data: boms,
    columns,
    getRowId: (bom) => bom.id,
  })

  /* --------------------------------- delete -------------------------------- */
  const closeDeleteDialog = () => {
    setBomToDelete(null)
    setDeleteError(null)
  }

  const handleDelete = async () => {
    if (!bomToDelete) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, id: bomToDelete.id })
      closeDeleteDialog()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {t("list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("list.description")}</p>
      </div>

      <DataTableToolbar
        search={
          <DataTableSearch
            value={search}
            onChange={setSearch}
            placeholder={t("list.search.placeholder")}
            clearLabel={t("list.search.clear")}
          />
        }
        actions={
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
              />
              {t("list.showInactive")}
            </label>
            {abilities.canCreate ? (
              <Button onClick={onCreateBom}>{t("actions.create")}</Button>
            ) : null}
          </div>
        }
      />

      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      <DataTable
        table={table}
        isLoading={isLoading}
        error={Boolean(error)}
        errorState={
          // A failed fetch is not "nothing here yet" (#1049, #1177): say the request
          // failed and offer a retry instead of the empty copy.
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="bom-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="bom-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(bom) => onViewBom(bom.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {t("empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("empty.description")}
            </p>
          </div>
        }
        renderMobileCard={(row) => (
          <BomMobileCard
            bom={row.original}
            copy={{
              outputItemLabel: t("table.outputItem"),
              outputQtyLabel: t("table.outputQty"),
              linesLabel: t("table.lines"),
              statusLabel: t("table.status"),
              getStatusLabel,
              formatOutput,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("table.actionsFor", {
              name: row.original.name,
            })}
            onClick={() => onViewBom(row.original.id)}
          />
        )}
      />

      <ConfirmDialog
        open={bomToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDeleteDialog()
        }}
        title={t("delete.title")}
        description={
          deleteError ?? t("delete.description", { name: bomToDelete?.name })
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </div>
  )
}
