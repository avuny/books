import { useCallback, useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { useTranslation } from "react-i18next"
import {
  DataTable,
  DataTableMobileCard,
  useDataTable,
} from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Textarea } from "@workspace/ui/components/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { ApiErrorState } from "@/components/query-error-state"

import { formatMinorAmount } from "../../purchase-order-module/lib/format-money"
import {
  useSalesReturnAbilities,
  useSalesReturns,
  useDeleteReturnMutation,
  usePostReturnMutation,
  useReverseReturnMutation,
} from "../sales-return-api"
import { useSalesCreditNoteAbilities } from "../../sales-credit-note-module/sales-credit-note-api"
import { useSalesInvoices } from "../../sales-invoice-module/sales-invoice-api"
import { ReturnCreditNoteDialog } from "../credit/return-credit-note-dialog"
import type { SalesReturnDto } from "../types"

type Props = { orgId: string }

export function SalesReturnList({ orgId }: Props) {
  const { t, i18n } = useTranslation("sales-return")
  const abilities = useSalesReturnAbilities(orgId)
  const { returns, isLoading, error: loadError, refetch } = useSalesReturns(orgId)
  const postMutation = usePostReturnMutation(orgId)
  const reverseMutation = useReverseReturnMutation(orgId)
  const deleteMutation = useDeleteReturnMutation(orgId)
  const noteAbilities = useSalesCreditNoteAbilities(orgId)
  const { invoices } = useSalesInvoices(orgId)
  const [reversing, setReversing] = useState<SalesReturnDto | null>(null)
  const [crediting, setCrediting] = useState<SalesReturnDto | null>(null)
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)

  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
      return true
    } catch (e) {
      setError(parseApiError(e).message || null)
      return false
    }
  }

  const reverse = async () => {
    if (!reversing) return
    if (
      await run(() =>
        reverseMutation.mutateAsync({
          orgId,
          id: reversing.id,
          data: { reason: reason.trim() },
        })
      )
    ) {
      setReversing(null)
      setReason("")
    }
  }

  const statusLabel = useCallback(
    (value: SalesReturnDto["status"]) => t(`labels.status.${value}`),
    [t]
  )

  const totalCost = useCallback(
    (r: SalesReturnDto) =>
      r.totalCost !== undefined
        ? formatMinorAmount(r.totalCost, r.currency, i18n.language)
        : "—",
    [i18n.language]
  )

  /**
   * #2172: the actions are the same on both layouts. On a phone the row used to sit past the
   * right edge of a seven-column table, so the buttons that make a return useful - post it,
   * credit it, reverse it - were only reachable by a sideways scroll nobody was told about.
   * One component, rendered in the actions cell on desktop and in the card on a phone, keeps
   * the two layouts honest with each other instead of drifting.
   */
  const rowActions = useCallback(
    (r: SalesReturnDto, layout: "row" | "column" = "row") => (
    <div
      className={
        layout === "row"
          ? "flex flex-wrap gap-2"
          : "flex flex-col items-stretch gap-2"
      }
    >
      {r.status === "DRAFT" && abilities.canPostReturn ? (
        <Button
          loading={postMutation.isPending}
          size="sm"
          variant="outline"
          disabled={postMutation.isPending}
          onClick={() => run(() => postMutation.mutateAsync({ orgId, id: r.id }))}
        >
          {t("ui.post")}
        </Button>
      ) : null}
      {r.status === "DRAFT" && abilities.canDeleteReturn ? (
        <Button
          loading={deleteMutation.isPending}
          size="sm"
          variant="outline"
          disabled={deleteMutation.isPending}
          onClick={() =>
            run(() => deleteMutation.mutateAsync({ orgId, id: r.id }))
          }
        >
          {t("ui.delete")}
        </Button>
      ) : null}
      {r.status === "POSTED" &&
      noteAbilities.canCreateNote &&
      noteAbilities.canPostNote ? (
        <Button size="sm" variant="outline" onClick={() => setCrediting(r)}>
          {t("ui.creditNote.action")}
        </Button>
      ) : null}
      {r.status === "POSTED" && abilities.canReverseReturn ? (
        <Button size="sm" variant="outline" onClick={() => setReversing(r)}>
          {t("ui.reverse")}
        </Button>
      ) : null}
      </div>
    ),
    [t, orgId, abilities, noteAbilities, postMutation, deleteMutation]
  )

  const columns = useMemo<ColumnDef<SalesReturnDto>[]>(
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
        accessorKey: "returnDate",
        header: t("ui.date"),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="tabular-nums">{row.original.returnDate}</span>
        ),
      },
      {
        id: "delivery",
        header: t("ui.delivery"),
        enableSorting: false,
        cell: ({ row }) =>
          row.original.salesDeliveryNumber ?? row.original.salesDeliveryId,
      },
      {
        id: "lines",
        header: t("ui.lines"),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="tabular-nums">{row.original.lines.length}</span>
        ),
      },
      {
        id: "totalCost",
        header: t("ui.totalCost"),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="tabular-nums">{totalCost(row.original)}</span>
        ),
      },
      {
        accessorKey: "status",
        header: t("ui.status"),
        enableSorting: false,
        cell: ({ row }) => statusLabel(row.original.status),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => rowActions(row.original),
      },
    ],
    [t, rowActions, statusLabel, totalCost]
  )

  const table = useDataTable<SalesReturnDto>({
    data: returns,
    columns,
    getRowId: (r) => r.id,
  })

  return (
    <div className="flex flex-col gap-4 p-6">
      <div>
        <h1 className="text-xl font-semibold">{t("ui.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("ui.description")}</p>
      </div>
      {error && !reversing ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : null}
      <DataTable
        table={table}
        isLoading={isLoading}
        error={Boolean(loadError)}
        errorState={
          // A failed fetch is not "nothing here yet" (#1049): say the request failed and
          // offer the retry instead of the empty copy.
          <ApiErrorState
            error={loadError}
            onRetry={() => refetch()}
            testId="sales-return-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says they
          // may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={loadError}
            onRetry={() => refetch()}
            testId="sales-return-list-stale-error"
            variant="banner"
          />
        }
        emptyState={
          <p className="px-6 py-6 text-center text-sm text-muted-foreground">
            {t("ui.none")}
          </p>
        }
        renderMobileCard={(row) => (
          <DataTableMobileCard
            title={row.original.number}
            subtitle={row.original.customerName ?? undefined}
            badge={
              <Badge variant="outline">
                {statusLabel(row.original.status)}
              </Badge>
            }
            fields={[
              // Identifier-shaped values, kept on one line (#2181). `wrap` renders `break-words`,
              // and CSS allows a line break after a hyphen, so the date came out as "2026-12-" /
              // "25" and the delivery number as "DN-" / "000002" at 390px. A document number read
              // as two lines is a different number. `wrap` stays on so neither value is ever
              // clipped; both shapes fit the two-column grid at this width.
              {
                label: t("ui.date"),
                value: (
                  <span className="whitespace-nowrap">
                    {row.original.returnDate}
                  </span>
                ),
                wrap: true,
              },
              {
                label: t("ui.delivery"),
                value: (
                  <span className="whitespace-nowrap">
                    {row.original.salesDeliveryNumber ??
                      row.original.salesDeliveryId}
                  </span>
                ),
                wrap: true,
              },
              { label: t("ui.lines"), value: row.original.lines.length },
              {
                label: t("ui.totalCost"),
                value: totalCost(row.original),
                wrap: true,
              },
            ]}
            // Stacked, not side by side: `DataTableMobileCard` puts actions in a `shrink-0`
            // column, and two buttons laid out in a row take so much of a 390px card that the
            // number, date, delivery and total all truncate to "S…", "20…", "DN…", "0.4…".
            // The first capture at this head showed exactly that. A column keeps the buttons
            // reachable and gives the values the width to be read.
            actions={rowActions(row.original, "column")}
          />
        )}
      />
      {crediting ? (
        <ReturnCreditNoteDialog
          orgId={orgId}
          salesReturn={crediting}
          invoices={invoices}
          onClose={() => setCrediting(null)}
        />
      ) : null}
      <Dialog
        open={Boolean(reversing)}
        onOpenChange={(o) => !o && setReversing(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("ui.reverseTitle")}</DialogTitle>
            <DialogDescription>
              {error ?? t("ui.reverseDescription")}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("ui.reason")}
            aria-label={t("ui.reason")}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setReversing(null)}>
              {t("ui.cancel")}
            </Button>
            <Button
              loading={reverseMutation.isPending}
              onClick={reverse}
              disabled={reverseMutation.isPending || !reason.trim()}
            >
              {t("ui.reverse")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
