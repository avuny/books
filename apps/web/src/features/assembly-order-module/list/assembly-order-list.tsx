import { useCallback, useMemo, useState } from "react"
import { Link } from "@tanstack/react-router"
import { Eye, Pencil, Trash2 } from "lucide-react"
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
import { Input } from "@workspace/ui/components/input"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import {
  useAssemblyOrderAbilities,
  useAssemblyOrderCurrencyDigits,
  useAssemblyOrderList,
  useDeleteAssemblyOrderMutation,
} from "../assembly-order-api"
import { fromMinorUnits, statusLabel } from "../lib"
import type { AssemblyOrderListRow } from "../types"
import { createAssemblyOrderColumns } from "./assembly-order-columns"
import { AssemblyOrderMobileCard } from "./assembly-order-mobile-card"

const STATUSES = ["DRAFT", "POSTED", "REVERSED", "CANCELLED"] as const

type AssemblyOrderListProps = {
  orgId: string
  /** The route decides how to navigate to the order page. */
  onViewOrder: (orderId: string) => void
  /** The route decides where the create form lives. */
  onCreateOrder: () => void
  /** The route decides where the edit form lives. */
  onEditOrder: (orderId: string) => void
  /** The route decides where the reports page lives. */
  onViewReports: () => void
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function AssemblyOrderList({
  orgId,
  onViewOrder,
  onCreateOrder,
  onEditOrder,
  onViewReports,
}: AssemblyOrderListProps) {
  const { t } = useTranslation("assembly-order")

  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [orderToDelete, setOrderToDelete] =
    useState<AssemblyOrderListRow | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const { orders, total, isLoading, error, refetch } = useAssemblyOrderList(
    orgId,
    {
      search,
      status,
      from,
      to,
    }
  )
  const abilities = useAssemblyOrderAbilities(orgId)
  const digits = useAssemblyOrderCurrencyDigits(orgId)
  const deleteMutation = useDeleteAssemblyOrderMutation(orgId)

  const formatMoney = useCallback(
    (minor: string | null) =>
      minor === null ? "—" : fromMinorUnits(minor, digits),
    [digits]
  )
  const getStatusLabel = useCallback(
    (value: AssemblyOrderListRow["status"]) => statusLabel(t, value),
    [t]
  )

  /* --------------------------------- actions ------------------------------- */
  const getActions = useCallback(
    (order: AssemblyOrderListRow): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("page.view"),
          icon: <Eye className="size-4" />,
          onSelect: () => onViewOrder(order.id),
        },
      ]
      if (abilities.canUpdate && order.status === "DRAFT") {
        actions.push({
          id: "edit",
          label: t("page.edit"),
          icon: <Pencil className="size-4" />,
          onSelect: () => onEditOrder(order.id),
        })
      }
      if (abilities.canDelete && order.status === "DRAFT") {
        actions.push({
          id: "delete",
          label: t("page.delete"),
          icon: <Trash2 className="size-4" />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setOrderToDelete(order),
        })
      }
      return actions
    },
    [t, onViewOrder, onEditOrder, abilities.canUpdate, abilities.canDelete]
  )

  /* --------------------------------- columns ------------------------------- */
  const columns = useMemo(
    () =>
      createAssemblyOrderColumns({
        renderNumber: (order) => (
          <Link
            to="/organization/$orgId/assembly-orders/$orderId"
            params={{ orgId, orderId: order.id }}
            className="text-primary underline-offset-4 hover:underline"
          >
            {order.number}
          </Link>
        ),
        copy: {
          number: t("page.number"),
          date: t("page.date"),
          outputItem: t("page.outputItem"),
          outputQty: t("page.outputQty"),
          warehouse: t("page.warehouse"),
          totalCost: t("page.totalCost"),
          status: t("page.status"),
          actions: t("page.actions"),
          actionsFor: (number) => t("page.actionsFor", { number }),
          getStatusLabel,
          formatMoney,
        },
        getActions,
      }),
    [t, getActions, getStatusLabel, formatMoney, orgId]
  )

  const table = useDataTable<AssemblyOrderListRow>({
    data: orders,
    columns,
    getRowId: (order) => order.id,
  })

  /* --------------------------------- delete -------------------------------- */
  const closeDeleteDialog = () => {
    setOrderToDelete(null)
    setDeleteError(null)
  }

  const handleDelete = async () => {
    if (!orderToDelete) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, id: orderToDelete.id })
      closeDeleteDialog()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {t("page.title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("page.description")}</p>
      </div>

      <DataTableToolbar
        search={
          <DataTableSearch
            value={search}
            onChange={setSearch}
            placeholder={t("page.search")}
            clearLabel={t("page.clearSearch")}
          />
        }
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <select
              className="h-9 rounded-md border bg-background px-2 text-sm"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              aria-label={t("page.status")}
            >
              <option value="">{t("page.allStatuses")}</option>
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {getStatusLabel(value)}
                </option>
              ))}
            </select>
            <Input
              className="w-40"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              aria-label={t("page.fromDate")}
            />
            <Input
              className="w-40"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              aria-label={t("page.toDate")}
            />
            <Button variant="outline" onClick={onViewReports}>
              {t("page.reports")}
            </Button>
            {abilities.canCreate ? (
              <Button onClick={onCreateOrder}>{t("page.new")}</Button>
            ) : null}
          </div>
        }
      />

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
            testId="assembly-order-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="assembly-order-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(order) => onViewOrder(order.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {t("page.emptyTitle")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("page.emptyDescription")}
            </p>
          </div>
        }
        renderMobileCard={(row) => (
          <AssemblyOrderMobileCard
            order={row.original}
            renderTitle={
              <Link
                to="/organization/$orgId/assembly-orders/$orderId"
                params={{ orgId, orderId: row.original.id }}
                className="text-primary underline-offset-4 hover:underline"
              >
                {row.original.number}
              </Link>
            }
            copy={{
              dateLabel: t("page.date"),
              outputItemLabel: t("page.outputItem"),
              outputQtyLabel: t("page.outputQty"),
              warehouseLabel: t("page.warehouse"),
              totalCostLabel: t("page.totalCost"),
              statusLabel: t("page.status"),
              getStatusLabel,
              formatMoney,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("page.actionsFor", {
              number: row.original.number,
            })}
            onClick={() => onViewOrder(row.original.id)}
          />
        )}
      />

      <p className="text-xs text-muted-foreground">
        {t("page.totalCount", { count: total })}
      </p>

      <ConfirmDialog
        open={orderToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDeleteDialog()
        }}
        title={t("page.deleteTitle")}
        description={deleteError ?? t("page.deleteConfirm")}
        confirmLabel={t("page.delete")}
        cancelLabel={t("page.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </div>
  )
}
