import type { ReactNode } from "react"
import { ArrowLeft } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Skeleton } from "@workspace/ui/components/skeleton"

import type { BomDetailDto, BomEstimateResponse } from "../types"

export type BomDetailsViewCopy = {
  backLabel: string
  outputItemLabel: string
  outputQtyLabel: string
  notesLabel: string
  statusDefault: string
  statusActive: string
  statusInactive: string
  componentsTitle: string
  componentHeader: string
  quantityHeader: string
  unitHeader: string
  scrapHeader: string
  inactiveItem: string
  costLinesTitle: string
  costTypeHeader: string
  descriptionHeader: string
  amountHeader: string
  scalesWithQtyHeader: string
  estimateTitle: string
  estimateNote: string
  componentsTotal: string
  costsTotal: string
  totalLabel: string
  perUnit: string
  availabilityTitle: string
  warehouseLabel: string
  maxBuildable: string
  limitingItem: string
  availableHeader: string
  neededHeader: string
}

export type BomAvailabilityView = {
  maxBuildableQty: string
  limitingItemName: string | null
  lines: {
    itemId: string
    itemName: string | null
    availableBaseQty: string
    neededPerOutputBaseUnit: string
  }[]
}

export type BomDetailsViewProps = {
  bom: BomDetailDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the bill of materials when loading failed. */
  errorMessage?: string | null
  copy: BomDetailsViewCopy
  /** Already formatted for the organization currency. */
  formatMoney: (minor: string | null) => string
  estimateQty: string
  onEstimateQtyChange: (qty: string) => void
  estimate: BomEstimateResponse | null
  warehouseOptions: { value: string; label: string }[]
  warehouseId: string
  onWarehouseChange: (warehouseId: string) => void
  availability: BomAvailabilityView | null
  onBack?: () => void
  /** Edit / set-default / activate / delete buttons, built by the container. */
  actions?: ReactNode
  /** Shown under the header when an action failed. */
  actionError?: string | null
}

// UI only. No i18n, API, auth or navigation knowledge.
export function BomDetailsView({
  bom,
  isLoading,
  errorMessage,
  copy,
  formatMoney,
  estimateQty,
  onEstimateQtyChange,
  estimate,
  warehouseOptions,
  warehouseId,
  onWarehouseChange,
  availability,
  onBack,
  actions,
  actionError,
}: BomDetailsViewProps) {
  return (
    <div className="flex flex-col gap-4">
      {onBack ? (
        <div>
          <Button type="button" variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
            {copy.backLabel}
          </Button>
        </div>
      ) : null}

      {isLoading ? (
        <div className="grid gap-4" aria-busy>
          <Skeleton className="h-7 w-1/3" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : !bom ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl font-semibold text-foreground">
                {bom.code} · {bom.name}
              </h1>
              <p className="text-sm text-muted-foreground">
                {copy.outputItemLabel}: {bom.outputItemName ?? bom.outputItemId}{" "}
                · {copy.outputQtyLabel}: {bom.outputQty}{" "}
                {bom.outputUnitSymbol ?? ""} ·{" "}
                {bom.isDefault
                  ? copy.statusDefault
                  : bom.isActive
                    ? copy.statusActive
                    : copy.statusInactive}
              </p>
              {bom.notes ? (
                <p className="text-sm text-muted-foreground">{bom.notes}</p>
              ) : null}
            </div>
            {actions}
          </div>

          {actionError ? (
            <p role="alert" className="text-sm text-destructive">
              {actionError}
            </p>
          ) : null}

          <section className="rounded-lg border border-border">
            <h2 className="border-b border-border bg-muted/50 px-3 py-2 text-sm font-medium text-foreground">
              {copy.componentsTitle}
            </h2>
            <div
              className="overflow-x-auto"
              tabIndex={0}
              role="region"
              aria-label={copy.componentsTitle}
            >
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    {[
                      copy.componentHeader,
                      copy.quantityHeader,
                      copy.unitHeader,
                      copy.scrapHeader,
                    ].map((header) => (
                      <th
                        key={header}
                        className="px-3 py-2 text-start font-medium"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bom.lines.map((line) => (
                    <tr key={line.id} className="border-t border-border">
                      <td className="px-3 py-2 text-foreground">
                        {line.itemName ?? line.itemId}
                        {!line.itemIsActive ? (
                          <span className="ms-2 text-xs text-destructive">
                            {copy.inactiveItem}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {line.quantity}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {line.unitSymbol ?? ""}
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {line.scrapPercent}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {bom.costLines.length > 0 ? (
            <section className="rounded-lg border border-border">
              <h2 className="border-b border-border bg-muted/50 px-3 py-2 text-sm font-medium text-foreground">
                {copy.costLinesTitle}
              </h2>
              <div
                className="overflow-x-auto"
                tabIndex={0}
                role="region"
                aria-label={copy.costLinesTitle}
              >
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      {[
                        copy.costTypeHeader,
                        copy.descriptionHeader,
                        copy.amountHeader,
                        copy.scalesWithQtyHeader,
                      ].map((header) => (
                        <th
                          key={header}
                          className="px-3 py-2 text-start font-medium"
                        >
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bom.costLines.map((cost) => (
                      <tr key={cost.id} className="border-t border-border">
                        <td className="px-3 py-2 text-foreground">
                          {cost.costTypeName ?? cost.costTypeId}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {cost.description ?? "—"}
                        </td>
                        <td className="px-3 py-2 tabular-nums">
                          {formatMoney(cost.amountMinor)}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {cost.scalesWithQty ? "✓" : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          <section className="rounded-lg border border-border p-3">
            <h2 className="mb-2 text-sm font-medium text-foreground">
              {copy.estimateTitle}
            </h2>
            <p className="mb-2 text-xs text-muted-foreground">
              {copy.estimateNote}
            </p>
            <div className="mb-2 flex items-center gap-2">
              <Input
                className="w-32"
                value={estimateQty}
                onChange={(e) => onEstimateQtyChange(e.target.value)}
                placeholder={bom.outputQty}
                aria-label={copy.outputQtyLabel}
                inputMode="decimal"
              />
            </div>
            {estimate ? (
              <table className="w-full text-sm">
                <tbody>
                  {estimate.lines.map((line) => (
                    <tr key={line.itemId} className="border-t border-border">
                      <td className="px-2 py-1">
                        {line.itemName ?? line.itemId}
                      </td>
                      <td className="px-2 py-1 tabular-nums">
                        {line.consumedQty} {line.unitSymbol ?? ""}
                      </td>
                      <td className="px-2 py-1 text-end tabular-nums">
                        {formatMoney(line.lineTotalMinor)}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t border-border font-medium">
                    <td className="px-2 py-1">{copy.componentsTotal}</td>
                    <td />
                    <td className="px-2 py-1 text-end tabular-nums">
                      {formatMoney(estimate.componentsTotalMinor)}
                    </td>
                  </tr>
                  <tr className="border-t border-border">
                    <td className="px-2 py-1">{copy.costsTotal}</td>
                    <td />
                    <td className="px-2 py-1 text-end tabular-nums">
                      {formatMoney(estimate.costsTotalMinor)}
                    </td>
                  </tr>
                  <tr className="border-t border-border font-medium">
                    <td className="px-2 py-1">{copy.totalLabel}</td>
                    <td className="px-2 py-1 text-xs text-muted-foreground">
                      {formatMoney(estimate.perOutputUnitMinor)} {copy.perUnit}
                    </td>
                    <td className="px-2 py-1 text-end tabular-nums">
                      {formatMoney(estimate.totalMinor)} {estimate.currency}
                    </td>
                  </tr>
                </tbody>
              </table>
            ) : null}
          </section>

          <section className="rounded-lg border border-border p-3">
            <h2 className="mb-2 text-sm font-medium text-foreground">
              {copy.availabilityTitle}
            </h2>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <select
                className="h-9 rounded-md border bg-background px-2 text-sm"
                value={warehouseId}
                onChange={(e) => onWarehouseChange(e.target.value)}
                aria-label={copy.warehouseLabel}
              >
                {warehouseOptions.map((warehouse) => (
                  <option key={warehouse.value} value={warehouse.value}>
                    {warehouse.label}
                  </option>
                ))}
              </select>
              {availability ? (
                <span className="text-sm">
                  {copy.maxBuildable}:{" "}
                  <span className="font-medium tabular-nums">
                    {availability.maxBuildableQty}
                  </span>
                  {availability.limitingItemName ? (
                    <span className="ms-2 text-xs text-muted-foreground">
                      {copy.limitingItem}: {availability.limitingItemName}
                    </span>
                  ) : null}
                </span>
              ) : null}
            </div>
            {availability ? (
              <div
                className="overflow-x-auto"
                tabIndex={0}
                role="region"
                aria-label={copy.availabilityTitle}
              >
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      {[
                        copy.componentHeader,
                        copy.availableHeader,
                        copy.neededHeader,
                      ].map((header) => (
                        <th
                          key={header}
                          className="px-2 py-1 text-start font-medium"
                        >
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {availability.lines.map((line) => (
                      <tr key={line.itemId} className="border-t border-border">
                        <td className="px-2 py-1">
                          {line.itemName ?? line.itemId}
                        </td>
                        <td className="px-2 py-1 tabular-nums">
                          {line.availableBaseQty}
                        </td>
                        <td className="px-2 py-1 tabular-nums">
                          {line.neededPerOutputBaseUnit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </section>
        </>
      )}
    </div>
  )
}
