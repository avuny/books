import { useCallback, useMemo, useState } from "react"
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

import {
  useAssemblyOrderAbilities,
  useAssemblyOrderCurrencyDigits,
  useAssemblyOrderList,
  useDeleteAssemblyOrderMutation,
} from "../assembly-order-api"
import { fromMinorUnits } from "../lib"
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
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function AssemblyOrderList({
  orgId,
  onViewOrder,
  onCreateOrder,
  onEditOrder,
}: AssemblyOrderListProps) {
  const { t } = useTranslation("assembly-order")

  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [orderToDelete, setOrderToDelete] =
    useState<AssemblyOrderListRow | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const { orders, total, isLoading } = useAssemblyOrderList(orgId, {
    search,
    status,
    from,
    to,
  })
  const abilities = useAssemblyOrderAbilities(orgId)
  const digits = useAssemblyOrderCurrencyDigits(orgId)
  const deleteMutation = useDeleteAssemblyOrderMutation(orgId)

  const formatMoney = useCallback(
    (minor: string | null) => (minor === null ? "—" : fromMinorUnits(minor, digits)),
    [digits]
  )
  const getStatusLabel = useCallback(
    (value: AssemblyOrderListRow["status"]) =>
      t(
        `status.${value.toLowerCase()}` as
          | "status.draft"
          | "status.posted"
          | "status.reversed"
          | "status.cancelled"
      ),
    [t]
  )

  /* --------------------------------- actions ------------------------------- */
  const getActions = useCallback(
    (order: AssemblyOrderListRow): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" />,
          onSelect: () => onViewOrder(order.id),
        },
      ]
      if (abilities.canUpdate && order.status === "DRAFT") {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" />,
          onSelect: () => onEditOrder(order.id),
        })
      }
      if (abilities.canDelete && order.status === "DRAFT") {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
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
        copy: {
          number: t("table.number"),
          date: t("table.date"),
          outputItem: t("table.outputItem"),
          outputQty: t("table.outputQty"),
          warehouse: t("table.warehouse"),
          totalCost: t("table.totalCost"),
          status: t("table.status"),
          actions: t("table.actions"),
          actionsFor: (number) => t("table.actionsFor", { number }),
          getStatusLabel,
          formatMoney,
        },
        getActions,
      }),
    [t, getActions, getStatusLabel, formatMoney]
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
          <div className="flex flex-wrap items-center gap-3">
            <select
              className="h-9 rounded-md border bg-background px-2 text-sm"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              aria-label={t("table.status")}
            >
              <option value="">{t("list.allStatuses")}</option>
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
              aria-label={t("list.fromDate")}
            />
            <Input
              className="w-40"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              aria-label={t("list.toDate")}
            />
            {abilities.canCreate ? (
              <Button onClick={onCreateOrder}>{t("actions.create")}</Button>
            ) : null}
          </div>
        }
      />

      <DataTable
        table={table}
        isLoading={isLoading}
        onRowClick={(order) => onViewOrder(order.id)}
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
          <AssemblyOrderMobileCard
            order={row.original}
            copy={{
              dateLabel: t("table.date"),
              outputItemLabel: t("table.outputItem"),
              outputQtyLabel: t("table.outputQty"),
              warehouseLabel: t("table.warehouse"),
              totalCostLabel: t("table.totalCost"),
              statusLabel: t("table.status"),
              getStatusLabel,
              formatMoney,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("table.actionsFor", {
              number: row.original.number,
            })}
            onClick={() => onViewOrder(row.original.id)}
          />
        )}
      />

      <p className="text-xs text-muted-foreground">
        {t("list.totalCount", { count: total })}
      </p>

      <ConfirmDialog
        open={orderToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDeleteDialog()
        }}
        title={t("delete.title")}
        description={
          deleteError ??
          t("delete.description", { number: orderToDelete?.number })
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </div>
  )
}
