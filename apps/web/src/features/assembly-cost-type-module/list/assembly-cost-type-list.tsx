import { useCallback, useMemo, useState } from "react"
import { Eye, Pencil, Power, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
  ConfirmDialog,
  DataTable,
  DataTableSearch,
  DataTableToolbar,
  useDataTable,
  type RowAction,
} from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import {
  useAssemblyCostTypeAbilities,
  useAssemblyCostTypeCurrencyDigits,
  useAssemblyCostTypeList,
  useDeleteAssemblyCostTypeMutation,
  useUpdateAssemblyCostTypeMutation,
} from "../assembly-cost-type-api"
import { AssemblyCostTypeButton, AssemblyCostTypeDialog } from "../forms"
import { fromMinorUnits } from "../lib"
import type { AssemblyCostTypeDto } from "../types"
import { createAssemblyCostTypeColumns } from "./assembly-cost-type-columns"
import { AssemblyCostTypeMobileCard } from "./assembly-cost-type-mobile-card"

type AssemblyCostTypeListProps = {
  orgId: string
  /** The route decides how to navigate to the cost type page. */
  onViewCostType: (costTypeId: string) => void
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function AssemblyCostTypeList({
  orgId,
  onViewCostType,
}: AssemblyCostTypeListProps) {
  const { t } = useTranslation("assembly-cost-type")

  const [search, setSearch] = useState("")
  const [showInactive, setShowInactive] = useState(false)
  const [costTypeToEdit, setCostTypeToEdit] =
    useState<AssemblyCostTypeDto | null>(null)
  const [costTypeToDelete, setCostTypeToDelete] =
    useState<AssemblyCostTypeDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const { costTypes, isLoading, error, refetch } = useAssemblyCostTypeList(
    orgId,
    {
      search,
      includeInactive: showInactive,
    }
  )
  const abilities = useAssemblyCostTypeAbilities(orgId)
  const digits = useAssemblyCostTypeCurrencyDigits(orgId)
  const updateMutation = useUpdateAssemblyCostTypeMutation(orgId)
  const deleteMutation = useDeleteAssemblyCostTypeMutation(orgId)

  const formatRate = useCallback(
    (costType: AssemblyCostTypeDto) =>
      costType.defaultRateMinor
        ? fromMinorUnits(costType.defaultRateMinor, digits)
        : "—",
    [digits]
  )
  const formatExpenseAccount = useCallback(
    (costType: AssemblyCostTypeDto) =>
      costType.expenseAccountCode
        ? `${costType.expenseAccountCode} ${costType.expenseAccountName ?? ""}`.trim()
        : "—",
    []
  )
  const getKindLabel = useCallback(
    (kind: AssemblyCostTypeDto["kind"]) => t(`labels.kind.${kind}`),
    [t]
  )
  const getStatusLabel = useCallback(
    (costType: AssemblyCostTypeDto) =>
      costType.isDefault
        ? t("status.default")
        : costType.isActive
          ? t("status.active")
          : t("status.inactive"),
    [t]
  )

  /* --------------------------------- actions ------------------------------- */
  const toggleActive = async (costType: AssemblyCostTypeDto) => {
    setActionError(null)
    try {
      await updateMutation.mutateAsync({
        orgId,
        id: costType.id,
        data: { isActive: !costType.isActive },
      })
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const getActions = useCallback(
    (costType: AssemblyCostTypeDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" />,
          onSelect: () => onViewCostType(costType.id),
        },
      ]
      if (abilities.canUpdate) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" />,
          onSelect: () => setCostTypeToEdit(costType),
        })
        actions.push({
          id: "toggle",
          label: costType.isActive
            ? t("actions.deactivate")
            : t("actions.activate"),
          icon: <Power className="size-4" />,
          onSelect: () => void toggleActive(costType),
        })
      }
      if (abilities.canDelete) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" />,
          variant: "destructive",
          separatorBefore: true,
          // Seeded defaults are never deleted; rename or deactivate them.
          disabled: costType.isDefault,
          onSelect: () => setCostTypeToDelete(costType),
        })
      }
      return actions
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [t, onViewCostType, abilities.canUpdate, abilities.canDelete]
  )

  /* --------------------------------- columns ------------------------------- */
  const columns = useMemo(
    () =>
      createAssemblyCostTypeColumns({
        copy: {
          name: t("table.name"),
          kind: t("table.kind"),
          rate: t("table.rate"),
          unitLabel: t("table.unitLabel"),
          status: t("table.status"),
          expenseAccount: t("table.expenseAccount"),
          actions: t("table.actions"),
          actionsFor: (name) => t("table.actionsFor", { name }),
          getKindLabel,
          formatRate,
          formatExpenseAccount,
          getStatusLabel,
        },
        getActions,
      }),
    [
      t,
      getActions,
      getKindLabel,
      formatRate,
      formatExpenseAccount,
      getStatusLabel,
    ]
  )

  const table = useDataTable<AssemblyCostTypeDto>({
    data: costTypes,
    columns,
    getRowId: (costType) => costType.id,
  })

  /* --------------------------------- delete -------------------------------- */
  const closeDeleteDialog = () => {
    setCostTypeToDelete(null)
    setDeleteError(null)
  }

  const handleDelete = async () => {
    if (!costTypeToDelete) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, id: costTypeToDelete.id })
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
              <AssemblyCostTypeButton orgId={orgId} />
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
            testId="assembly-cost-type-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="assembly-cost-type-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(costType) => onViewCostType(costType.id)}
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
          <AssemblyCostTypeMobileCard
            costType={row.original}
            copy={{
              kindLabel: t("table.kind"),
              rateLabel: t("table.rate"),
              expenseAccountLabel: t("table.expenseAccount"),
              statusLabel: t("table.status"),
              getKindLabel,
              formatRate,
              formatExpenseAccount,
              getStatusLabel,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("table.actionsFor", {
              name: row.original.name,
            })}
            onClick={() => onViewCostType(row.original.id)}
          />
        )}
      />

      {costTypeToEdit ? (
        <AssemblyCostTypeDialog
          orgId={orgId}
          costTypeId={costTypeToEdit.id}
          open
          onOpenChange={(open) => {
            if (!open) setCostTypeToEdit(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={costTypeToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDeleteDialog()
        }}
        title={t("delete.title")}
        description={
          deleteError ??
          t("delete.description", { name: costTypeToDelete?.name })
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </div>
  )
}
