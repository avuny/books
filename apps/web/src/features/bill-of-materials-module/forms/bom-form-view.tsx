import type { ReactNode } from "react"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import type {
  BomCostDraft,
  BomFormCopy,
  BomHeaderDraft,
  BomLineDraft,
} from "./bom-form-types"

export type BomUnitOption = { value: string; label: string }

/** A control with a visible label above it, matching the header fields. */
function Field({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <label className={className ? `block ${className}` : "block"}>
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  )
}

export type BomFormViewProps = {
  copy: BomFormCopy
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
  header: BomHeaderDraft
  onHeaderChange: (patch: Partial<BomHeaderDraft>) => void
  lines: BomLineDraft[]
  onLineChange: (index: number, patch: Partial<BomLineDraft>) => void
  onAddLine: () => void
  onRemoveLine: (index: number) => void
  costLines: BomCostDraft[]
  onCostChange: (index: number, patch: Partial<BomCostDraft>) => void
  onAddCost: () => void
  onRemoveCost: (index: number) => void
  /** Units of the given item, loaded by the container. */
  unitsFor: (itemId: string) => BomUnitOption[]
  costTypeOptions: BomUnitOption[]
  /** Async item picker, owned by the container (it needs the API). */
  renderItemPicker: (props: {
    value: string
    onChange: (itemId: string) => void
    placeholder: string
    disabled?: boolean
  }) => ReactNode
  onSubmit: () => void
  onCancel: () => void
  canWrite: boolean
}

// UI only. No i18n, API, auth or navigation knowledge.
export function BomFormView({
  copy,
  isPending,
  errorMessage,
  header,
  onHeaderChange,
  lines,
  onLineChange,
  onAddLine,
  onRemoveLine,
  costLines,
  onCostChange,
  onAddCost,
  onRemoveCost,
  unitsFor,
  costTypeOptions,
  renderItemPicker,
  onSubmit,
  onCancel,
  canWrite,
}: BomFormViewProps) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{copy.title}</h1>
        <p className="text-sm text-muted-foreground">{copy.description}</p>
      </div>

      {errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-3 rounded-lg border border-border p-3 sm:grid-cols-2">
        <Input
          value={header.code}
          onChange={(e) => onHeaderChange({ code: e.target.value })}
          placeholder={copy.code.label}
          aria-label={copy.code.label}
          disabled={isPending}
        />
        <Input
          value={header.name}
          onChange={(e) => onHeaderChange({ name: e.target.value })}
          placeholder={copy.name.label}
          aria-label={copy.name.label}
          disabled={isPending}
        />
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs text-muted-foreground">
            {copy.outputItem.label}
          </label>
          {renderItemPicker({
            value: header.outputItemId,
            onChange: (itemId) => onHeaderChange({ outputItemId: itemId }),
            placeholder: copy.outputItem.label,
            disabled: isPending,
          })}
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">
            {copy.unit.label}
          </label>
          <select
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            value={header.outputUnitId}
            onChange={(e) => onHeaderChange({ outputUnitId: e.target.value })}
            aria-label={copy.unit.label}
            disabled={isPending}
          >
            <option value="">{copy.unit.placeholder}</option>
            {unitsFor(header.outputItemId).map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
          </select>
        </div>
        <Input
          value={header.outputQty}
          onChange={(e) => onHeaderChange({ outputQty: e.target.value })}
          placeholder={copy.outputQty.label}
          aria-label={copy.outputQty.label}
          inputMode="decimal"
          disabled={isPending}
        />
        <div className="sm:col-span-2">
          <Input
            value={header.notes}
            onChange={(e) => onHeaderChange({ notes: e.target.value })}
            placeholder={copy.notes.placeholder}
            aria-label={copy.notes.label}
            disabled={isPending}
          />
        </div>
      </div>

      <section className="flex flex-col gap-2 rounded-lg border border-border p-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-foreground">
            {copy.componentsTitle}
          </h2>
          <Button
            size="sm"
            variant="outline"
            onClick={onAddLine}
            disabled={isPending}
          >
            {copy.addComponent}
          </Button>
        </div>
        {lines.map((line, index) => (
          <div
            key={index}
            className="grid grid-cols-2 items-end gap-2 sm:grid-cols-12"
          >
            <Field
              label={copy.component.label}
              className="col-span-2 sm:col-span-5"
            >
              {renderItemPicker({
                value: line.itemId,
                onChange: (itemId) =>
                  onLineChange(index, { itemId, unitId: "" }),
                placeholder: copy.component.label,
                disabled: isPending,
              })}
            </Field>
            <Field label={copy.unit.label} className="sm:col-span-2">
              <select
                className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                value={line.unitId}
                onChange={(e) =>
                  onLineChange(index, { unitId: e.target.value })
                }
                aria-label={copy.unit.label}
                disabled={isPending}
              >
                <option value="">{copy.unit.placeholder}</option>
                {unitsFor(line.itemId).map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={copy.quantity.label} className="sm:col-span-2">
              <Input
                className="w-full"
                value={line.quantity}
                onChange={(e) =>
                  onLineChange(index, { quantity: e.target.value })
                }
                placeholder={copy.quantity.label}
                aria-label={copy.quantity.label}
                inputMode="decimal"
                disabled={isPending}
              />
            </Field>
            <Field label={copy.scrap.label} className="sm:col-span-2">
              <Input
                className="w-full"
                value={line.scrapPercent}
                onChange={(e) =>
                  onLineChange(index, { scrapPercent: e.target.value })
                }
                placeholder={copy.scrap.label}
                aria-label={copy.scrap.label}
                inputMode="decimal"
                disabled={isPending}
              />
            </Field>
            <Button
              size="sm"
              variant="outline"
              className="sm:col-span-1"
              aria-label={copy.removeComponent}
              onClick={() => onRemoveLine(index)}
              disabled={isPending || lines.length === 1}
            >
              ×
            </Button>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-2 rounded-lg border border-border p-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-foreground">
            {copy.costLinesTitle}
          </h2>
          <Button
            size="sm"
            variant="outline"
            onClick={onAddCost}
            disabled={isPending}
          >
            {copy.addCostLine}
          </Button>
        </div>
        {costLines.map((cost, index) => (
          <div
            key={index}
            className="grid grid-cols-2 items-end gap-2 sm:grid-cols-12"
          >
            <Field label={copy.costType.label} className="sm:col-span-3">
              <select
                className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                value={cost.costTypeId}
                onChange={(e) =>
                  onCostChange(index, { costTypeId: e.target.value })
                }
                aria-label={copy.costType.label}
                disabled={isPending}
              >
                <option value="">{copy.costType.placeholder}</option>
                {costTypeOptions.map((ct) => (
                  <option key={ct.value} value={ct.value}>
                    {ct.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={copy.costDescription.label} className="sm:col-span-3">
              <Input
                className="w-full"
                value={cost.description}
                onChange={(e) =>
                  onCostChange(index, { description: e.target.value })
                }
                placeholder={copy.costDescription.label}
                aria-label={copy.costDescription.label}
                disabled={isPending}
              />
            </Field>
            <Field label={copy.quantity.label} className="sm:col-span-2">
              <Input
                className="w-full"
                value={cost.quantity}
                onChange={(e) =>
                  onCostChange(index, { quantity: e.target.value })
                }
                placeholder={copy.quantity.label}
                aria-label={copy.quantity.label}
                inputMode="decimal"
                disabled={isPending}
              />
            </Field>
            <Field label={copy.rate.label} className="sm:col-span-2">
              <Input
                className="w-full"
                value={cost.rate}
                onChange={(e) => onCostChange(index, { rate: e.target.value })}
                placeholder={copy.rate.label}
                aria-label={copy.rate.label}
                inputMode="decimal"
                disabled={isPending}
              />
            </Field>
            <Field label={copy.amount.label} className="sm:col-span-1">
              <Input
                className="w-full"
                value={cost.amount}
                onChange={(e) =>
                  onCostChange(index, { amount: e.target.value })
                }
                placeholder={copy.amount.label}
                aria-label={copy.amount.label}
                inputMode="decimal"
                disabled={isPending}
              />
            </Field>
            <label className="flex items-center gap-1 text-xs text-muted-foreground sm:col-span-1">
              <input
                type="checkbox"
                checked={cost.scalesWithQty}
                onChange={(e) =>
                  onCostChange(index, { scalesWithQty: e.target.checked })
                }
                disabled={isPending}
              />
              {copy.scalesWithQty}
            </label>
            <Button
              size="sm"
              variant="outline"
              className="sm:col-span-1"
              aria-label={copy.removeCostLine}
              onClick={() => onRemoveCost(index)}
              disabled={isPending}
            >
              ×
            </Button>
          </div>
        ))}
      </section>

      <div className="flex gap-2">
        {canWrite ? (
          <Button loading={isPending} onClick={onSubmit}>
            {isPending ? copy.submittingLabel : copy.submitLabel}
          </Button>
        ) : null}
        <Button variant="outline" onClick={onCancel}>
          {copy.cancelLabel}
        </Button>
      </div>
    </div>
  )
}
