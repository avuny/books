import { DocumentMobileCard } from "@/components/document-mobile-card"
import { useCallback, useMemo, useState } from "react"
import type { ColumnDef, PaginationState } from "@tanstack/react-table"
import { useTranslation } from "react-i18next"
import { ApiErrorState } from "@/components/query-error-state"
import {
  DataTable,
  DataTablePagination,
  DataTableSearch,
  DataTableToolbar,
  DataTableViewTabs,
  getTablePaginationProps,
  useDataTable,
} from "@workspace/ui/blocks/data-table"

import { formatMinorAmount } from "../../purchase-order-module/lib/format-money"
import { useSalesInvoices } from "../sales-invoice-api"
import type { InvoiceScope, SalesInvoiceDto } from "../types"
import { filterInvoices, invoiceTotalsByCurrency } from "./invoice-list-filter"

type Props = {
  orgId: string
  onViewInvoice: (id: string) => void
  headerAction?: React.ReactNode
}

const SCOPES: InvoiceScope[] = ["all", "DRAFT", "POSTED", "REVERSED"]

/**
 * #1644: parity with the sales-orders list - search, pagination and a
 * footer total. The list endpoint returns every invoice, so the scope tab
 * and search filter the fetched rows and the table paginates that set in
 * memory; the footer total sums every matching invoice per currency.
 */
export function SalesInvoiceList({
  orgId,
  onViewInvoice,
  headerAction,
}: Props) {
  const { t, i18n } = useTranslation("sales-invoice")
  const { invoices, isLoading, error, refetch } = useSalesInvoices(orgId)
  const [scope, setScope] = useState<InvoiceScope>("all")
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })

  const rows = useMemo(
    () => filterInvoices(invoices, scope, search),
    [invoices, scope, search]
  )
  const footerTotals = useMemo(() => invoiceTotalsByCurrency(rows), [rows])

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    []
  )

  const columns = useMemo<ColumnDef<SalesInvoiceDto>[]>(
    () => [
      {
        accessorKey: "number",
        header: t("ui.number"),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="font-medium">{row.original.number}</span>
        ),
      },
      {
        id: "customer",
        header: t("ui.customer"),
        enableSorting: false,
        cell: ({ row }) => row.original.customerName ?? "",
      },
      {
        id: "order",
        header: t("ui.order"),
        enableSorting: false,
        cell: ({ row }) => row.original.salesOrderNumber ?? "",
      },
      {
        accessorKey: "dueDate",
        header: t("ui.dueDate"),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="tabular-nums">{row.original.dueDate}</span>
        ),
      },
      {
        accessorKey: "total",
        header: t("ui.total"),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="tabular-nums">
            {formatMinorAmount(
              row.original.total,
              row.original.currency,
              i18n.language
            )}
          </span>
        ),
      },
      {
        id: "outstanding",
        header: t("ui.outstanding"),
        enableSorting: false,
        cell: ({ row }) =>
          row.original.status === "POSTED" ? (
            <span className="tabular-nums">
              {formatMinorAmount(
                row.original.outstandingAmount,
                row.original.currency,
                i18n.language
              )}
            </span>
          ) : (
            ""
          ),
      },
      {
        id: "status",
        header: t("ui.status"),
        enableSorting: false,
        cell: ({ row }) => t(`labels.status.${row.original.status}`),
      },
      {
        id: "payment",
        header: t("ui.payment"),
        enableSorting: false,
        cell: ({ row }) =>
          row.original.paymentStatus
            ? t(`labels.paymentStatus.${row.original.paymentStatus}`)
            : "",
      },
    ],
    [t, i18n.language]
  )

  const table = useDataTable<SalesInvoiceDto>({
    data: rows,
    columns,
    getRowId: (row) => row.id,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">{t("ui.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("ui.description")}</p>
        </div>
        {headerAction}
      </div>

      <DataTableViewTabs
        ariaLabel={t("ui.title")}
        value={scope}
        onValueChange={(val) => {
          const next = SCOPES.find((s) => s === val)
          if (!next) return
          setScope(next)
          resetPage()
        }}
        tabs={SCOPES.map((s) => ({ value: s, label: t(`ui.tabs.${s}`) }))}
      />

      <DataTableToolbar
        search={
          <DataTableSearch
            value={search}
            onChange={(next) => {
              setSearch(next)
              resetPage()
            }}
            placeholder={t("ui.searchPlaceholder")}
            clearLabel={t("ui.searchClear")}
          />
        }
      />

      <DataTable
        table={table}
        isLoading={isLoading}
        error={Boolean(error)}
        errorState={
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="sales-invoice-list-error"
          />
        }
        staleErrorState={
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="sales-invoice-list-stale-error"
            variant="banner"
          />
        }
        renderMobileCard={(row) => (
          // #2173: eight columns at 390px put `status` and `payment` off the right edge
          // with no affordance saying so. The card carries every column the table does.
          <DocumentMobileCard
            title={row.original.number}
            subtitle={row.original.customerName ?? ""}
            badge={
              <span className="text-xs text-muted-foreground">
                {t(`labels.status.${row.original.status}`)}
              </span>
            }
            fields={[
              {
                label: t("ui.order"),
                value: row.original.salesOrderNumber ?? "",
              },
              { label: t("ui.dueDate"), value: row.original.dueDate },
              {
                label: t("ui.total"),
                value: formatMinorAmount(
                  row.original.total,
                  row.original.currency,
                  i18n.language
                ),
                wide: true,
              },
              {
                label: t("ui.outstanding"),
                value:
                  row.original.status === "POSTED"
                    ? formatMinorAmount(
                        row.original.outstandingAmount,
                        row.original.currency,
                        i18n.language
                      )
                    : "",
              },
              {
                label: t("ui.payment"),
                value: row.original.paymentStatus
                  ? t(`labels.paymentStatus.${row.original.paymentStatus}`)
                  : "",
              },
            ]}
            onClick={() => onViewInvoice(row.original.id)}
          />
        )}
        onRowClick={(row) => onViewInvoice(row.id)}
        emptyState={
          <div className="px-6 py-16 text-center text-sm text-muted-foreground">
            {t("ui.none")}
          </div>
        }
        footer={
          <div className="flex flex-col gap-3">
            <p className="text-sm">
              <span className="text-muted-foreground">
                {t("ui.footerTotal")}:{" "}
              </span>
              <span className="font-medium tabular-nums">
                {footerTotals.length === 0
                  ? "—"
                  : footerTotals
                      .map(({ currency, totalMinor }) =>
                        formatMinorAmount(totalMinor, currency, i18n.language)
                      )
                      .join(" · ")}
              </span>
            </p>
            <DataTablePagination
              {...paginationProps}
              copy={{
                navLabel: t("pagination.nav"),
                previous: t("pagination.previous"),
                next: t("pagination.next"),
                rowsPerPage: t("pagination.rowsPerPage"),
                summary: ({ from, to, total: count }) =>
                  t("pagination.showing", { from, to, total: count }),
                pageOf: (page, pageCount) =>
                  t("pagination.pageOf", { page, pageCount }),
                pageLabel: (page) => t("pagination.goTo", { page }),
              }}
            />
          </div>
        }
      />
    </div>
  )
}
