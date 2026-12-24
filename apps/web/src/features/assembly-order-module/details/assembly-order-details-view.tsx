import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@workspace/ui/components/button"

import type { TraceAssemblyOrder200Data } from "@/api/model"
import { statusLabel } from "../lib/labels"
import type { AssemblyOrderDetailDto } from "../types"

export type AssemblyOrderAbilities = {
  canUpdate: boolean
  canCreate: boolean
  canPost: boolean
  canReverse: boolean
  canCancel: boolean
  canDelete: boolean
}

export type AssemblyOrderDetailsViewProps = {
  order: AssemblyOrderDetailDto
  trace: TraceAssemblyOrder200Data | null
  abilities: AssemblyOrderAbilities
  pending: boolean
  error: string | null
  onEdit: () => void
  onCopy: () => void
  onPost: () => void
  onReverse: () => void
  onCancel: () => void
  onDelete: () => void
  /** Opens the cost breakdown report for this order. */
  onViewCostBreakdown: () => void
  onBack: () => void
}

export function AssemblyOrderDetailsView(props: AssemblyOrderDetailsViewProps) {
  const { t } = useTranslation("assembly-order")
  const {
    order,
    trace,
    abilities,
    pending,
    error,
    onEdit,
    onCopy,
    onPost,
    onReverse,
    onCancel,
    onDelete,
    onBack,
  } = props
  const { onViewCostBreakdown } = props
  const isDraft = order.status === "DRAFT"
  const isPosted = order.status === "POSTED"

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            {order.number} · {statusLabel(t, order.status)}
          </h1>
          <p className="text-sm text-muted-foreground">
            {order.assemblyDate} · {order.warehouseName ?? order.warehouseId}
            {order.bomCode ? ` · ${order.bomCode}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isDraft && abilities.canUpdate ? (
            <Button variant="outline" onClick={onEdit}>
              {t("page.edit")}
            </Button>
          ) : null}
          {abilities.canCreate ? (
            <Button variant="outline" onClick={onCopy}>
              {t("page.copy")}
            </Button>
          ) : null}
          {isDraft && abilities.canPost ? (
            <Button variant="outline" loading={pending} onClick={onPost}>
              {t("page.post")}
            </Button>
          ) : null}
          {isPosted && abilities.canReverse ? (
            <Button variant="outline" loading={pending} onClick={onReverse}>
              {t("page.reverse")}
            </Button>
          ) : null}
          {isDraft && abilities.canCancel ? (
            <Button variant="outline" loading={pending} onClick={onCancel}>
              {t("page.cancelOrder")}
            </Button>
          ) : null}
          {isDraft && abilities.canDelete ? (
            <Button variant="outline" loading={pending} onClick={onDelete}>
              {t("page.delete")}
            </Button>
          ) : null}
          <Button variant="outline" onClick={onViewCostBreakdown}>
            {t("reports.cost.title")}
          </Button>
          <Button variant="outline" onClick={onBack}>
            {t("page.back")}
          </Button>
        </div>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="grid grid-cols-2 gap-3 rounded-md border p-3 text-sm sm:grid-cols-4">
        <Field
          label={t("page.outputItem")}
          value={order.outputs[0]?.itemName ?? order.outputs[0]?.itemId ?? "—"}
        />
        <Field
          label={t("page.outputQty")}
          value={order.outputs[0]?.quantity ?? "—"}
        />
        <Field
          label={t("page.materialCost")}
          value={order.materialCostMinor ?? "—"}
        />
        <Field
          label={t("page.additionalCost")}
          value={order.additionalCostMinor ?? "—"}
        />
        <Field
          label={t("page.totalCost")}
          value={order.totalCostMinor ?? "—"}
        />
        <Field
          label={t("page.resultBatch")}
          value={order.outputs[0]?.batchNumber ?? "—"}
        />
        <Field
          label={t("page.consumeMovement")}
          value={order.consumeMovementId ?? "—"}
        />
        <Field
          label={t("page.produceMovement")}
          value={order.produceMovementId ?? "—"}
        />
        <Field
          label={t("page.journalEntry")}
          value={order.journalEntryId ?? "—"}
        />
      </div>

      <Section title={t("page.components")}>
        <Table
          label={t("page.components")}
          head={[
            t("page.component"),
            t("page.location"),
            t("page.quantity"),
            t("page.plannedQuantity"),
            t("page.batch"),
          ]}
          rows={order.components.map((c) => [
            c.itemName ?? c.itemId,
            c.fromLocationName ?? c.fromLocationId,
            `${c.quantity} ${c.unitSymbol ?? ""}`.trim(),
            c.plannedBaseQty ?? "—",
            c.batchNumber ?? t("page.autoBatch"),
          ])}
        />
      </Section>

      <Section title={t("page.costLines")}>
        <Table
          label={t("page.costLines")}
          head={[
            t("page.costType"),
            t("page.quantity"),
            t("page.rate"),
            t("page.amount"),
          ]}
          rows={order.costLines.map((c) => [
            c.costTypeName ?? c.costTypeId,
            c.quantity ?? "—",
            c.rateMinor ?? "—",
            c.amountMinor,
          ])}
        />
      </Section>

      {order.consumptions.length ? (
        <Section title={t("page.consumptions")}>
          <Table
            label={t("page.consumptions")}
            head={[
              t("page.component"),
              t("page.location"),
              t("page.batch"),
              t("page.quantity"),
              t("page.value"),
            ]}
            rows={order.consumptions.map((c) => [
              c.itemName ?? c.itemId,
              c.fromLocationId,
              c.batchNumber ?? "—",
              c.baseQty,
              c.valueMinor,
            ])}
          />
        </Section>
      ) : null}

      {trace ? (
        <Section title={t("page.trace")}>
          {trace.output ? (
            <p className="text-sm text-muted-foreground">
              {trace.output.itemName ?? trace.output.itemId}
              {trace.output.batchNumber ? ` · ${trace.output.batchNumber}` : ""}
              {trace.output.valueMinor ? ` · ${trace.output.valueMinor}` : ""}
            </p>
          ) : null}
          <Table
            label={t("page.trace")}
            head={[
              t("page.component"),
              t("page.location"),
              t("page.batch"),
              t("page.quantity"),
              t("page.value"),
            ]}
            rows={trace.components.map((c) => [
              c.itemName ?? c.itemId,
              c.fromLocationName ?? c.fromLocationId,
              c.batchNumber ?? "—",
              c.baseQty,
              c.valueMinor,
            ])}
          />
        </Section>
      ) : null}
    </div>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="tabular-nums">{value}</p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-md border p-3">
      <h2 className="text-sm font-medium">{title}</h2>
      {children}
    </div>
  )
}

function Table({
  head,
  rows,
  label,
}: {
  head: string[]
  rows: string[][]
  label: string
}) {
  return (
    <div
      className="overflow-x-auto"
      tabIndex={0}
      role="region"
      aria-label={label}
    >
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-xs text-muted-foreground">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="px-3 py-2 text-start font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t">
              {row.map((cell, j) => (
                <td key={j} className="px-3 py-2 tabular-nums">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 ? (
            <tr className="border-t">
              <td
                className="px-3 py-4 text-center text-muted-foreground"
                colSpan={head.length}
              >
                —
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  )
}
