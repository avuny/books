import type { PreviewAssemblyOrder200Data } from "@/api/model"
import { useTranslation } from "react-i18next"
import {
  AsyncCombobox,
  type AsyncComboboxCopy,
  type AsyncOptionsSource,
} from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

/** One component line as the form holds it: the item, where it comes from, its unit and planned qty. */
export type ComponentDraft = {
  itemId: string
  fromLocationId: string
  unitId: string
  quantity: string
}
/** One additional-cost line as the form holds it: money stays text until the payload is built. */
export type CostDraft = {
  costTypeId: string
  description: string
  quantity: string
  rate: string
  amount: string
  scalesWithQty: boolean
}
/** The produced batch. Only the first output row is editable in the UI. */
export type OutputDraft = {
  itemId: string
  unitId: string
  quantity: string
  toLocationId: string
  batchNumber: string
  expiresOn: string
}
export type HeaderDraft = {
  warehouseId: string
  assemblyDate: string
  bomId: string
  notes: string
}
export type SelectOption = { value: string; label: string }

export type AssemblyOrderFormViewProps = {
  orderId?: string
  canWrite: boolean
  pending: boolean
  saving: boolean
  error: string | null
  header: HeaderDraft
  onHeaderChange: (patch: Partial<HeaderDraft>) => void
  warehouses: SelectOption[]
  bomOptions: SelectOption[]
  output: OutputDraft
  onOutputChange: (patch: Partial<OutputDraft>) => void
  onOutputItemChange: (itemId: string) => void
  locations: SelectOption[]
  outputUnitOptions: SelectOption[]
  components: ComponentDraft[]
  onComponentChange: (index: number, patch: Partial<ComponentDraft>) => void
  onComponentItemChange: (index: number, itemId: string) => void
  onAddComponent: () => void
  onRemoveComponent: (index: number) => void
  unitOptions: (itemId: string) => SelectOption[]
  costLines: CostDraft[]
  onCostChange: (index: number, patch: Partial<CostDraft>) => void
  onAddCostLine: () => void
  costTypeOptions: SelectOption[]
  itemSource: AsyncOptionsSource
  comboboxCopy: AsyncComboboxCopy
  preview: PreviewAssemblyOrder200Data | null
  onPreview: () => void
  onSave: () => void
  onCancel: () => void
}

const selectClass = "h-9 rounded-md border bg-background px-2 text-sm"
const fieldClass = "flex flex-col gap-1 text-xs text-muted-foreground"

export function AssemblyOrderFormView(props: AssemblyOrderFormViewProps) {
  const { t } = useTranslation("assembly-order")
  const {
    orderId,
    canWrite,
    pending,
    saving,
    error,
    header,
    onHeaderChange,
    warehouses,
    bomOptions,
    output,
    onOutputChange,
    onOutputItemChange,
    locations,
    outputUnitOptions,
    components,
    onComponentChange,
    onComponentItemChange,
    onAddComponent,
    onRemoveComponent,
    unitOptions,
    costLines,
    onCostChange,
    onAddCostLine,
    costTypeOptions,
    itemSource,
    comboboxCopy,
    preview,
    onPreview,
    onSave,
    onCancel,
  } = props

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">
          {orderId ? t("page.edit") : t("page.new")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("page.description")}</p>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-4">
        <label className={fieldClass}>
          {t("page.warehouse")}
          <select
            className={selectClass}
            value={header.warehouseId}
            onChange={(e) => onHeaderChange({ warehouseId: e.target.value })}
            disabled={pending}
          >
            <option value="">{t("page.warehouse")}</option>
            {warehouses.map((w) => (
              <option key={w.value} value={w.value}>
                {w.label}
              </option>
            ))}
          </select>
        </label>
        <label className={fieldClass}>
          {t("page.date")}
          <Input
            type="date"
            value={header.assemblyDate}
            onChange={(e) => onHeaderChange({ assemblyDate: e.target.value })}
            disabled={pending}
          />
        </label>
        <label className={fieldClass}>
          {t("page.bom")}
          <select
            className={selectClass}
            value={header.bomId}
            onChange={(e) => onHeaderChange({ bomId: e.target.value })}
            disabled={pending || !output.itemId}
          >
            <option value="">{t("page.bom")}</option>
            {bomOptions.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>
        </label>
        <label className={fieldClass}>
          {t("page.notes")}
          <Input
            value={header.notes}
            onChange={(e) => onHeaderChange({ notes: e.target.value })}
            disabled={pending}
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-6">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs text-muted-foreground">
            {t("page.outputItem")}
          </label>
          <AsyncCombobox
            value={output.itemId || null}
            onValueChange={(v) => onOutputItemChange(v ?? "")}
            source={itemSource}
            copy={comboboxCopy}
            placeholder={t("page.outputItem")}
            disabled={pending}
          />
        </div>
        <label className={fieldClass}>
          {t("page.unit")}
          <select
            className={selectClass}
            value={output.unitId}
            onChange={(e) => onOutputChange({ unitId: e.target.value })}
            disabled={pending}
          >
            <option value="">{t("page.unit")}</option>
            {outputUnitOptions.map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
          </select>
        </label>
        <label className={fieldClass}>
          {t("page.outputQty")}
          <Input
            value={output.quantity}
            onChange={(e) => onOutputChange({ quantity: e.target.value })}
            disabled={pending}
          />
        </label>
        <label className={fieldClass}>
          {t("page.location")}
          <select
            className={selectClass}
            value={output.toLocationId}
            onChange={(e) => onOutputChange({ toLocationId: e.target.value })}
            disabled={pending}
          >
            <option value="">{t("page.location")}</option>
            {locations.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label className={fieldClass}>
          {t("page.batch")}
          <Input
            value={output.batchNumber}
            onChange={(e) => onOutputChange({ batchNumber: e.target.value })}
            placeholder={t("page.autoBatch")}
            disabled={pending}
          />
        </label>
        <label className={fieldClass}>
          {t("page.expiry")}
          <Input
            type="date"
            value={output.expiresOn}
            onChange={(e) => onOutputChange({ expiresOn: e.target.value })}
            disabled={pending}
          />
        </label>
      </div>

      <div className="flex flex-col gap-2 rounded-md border p-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">{t("page.components")}</h2>
          <Button
            size="sm"
            variant="outline"
            onClick={onAddComponent}
            disabled={pending}
          >
            {t("page.addComponent")}
          </Button>
        </div>
        {components.map((c, i) => (
          <div
            key={i}
            className="grid grid-cols-2 items-end gap-2 sm:grid-cols-12"
          >
            <div className="col-span-2 sm:col-span-4">
              <AsyncCombobox
                value={c.itemId || null}
                onValueChange={(v) => onComponentItemChange(i, v ?? "")}
                source={itemSource}
                copy={comboboxCopy}
                placeholder={t("page.component")}
                disabled={pending}
              />
            </div>
            <select
              className={`${selectClass} sm:col-span-3`}
              value={c.fromLocationId}
              onChange={(e) =>
                onComponentChange(i, { fromLocationId: e.target.value })
              }
              disabled={pending}
              aria-label={t("page.location")}
            >
              <option value="">{t("page.location")}</option>
              {locations.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
            <select
              className={`${selectClass} sm:col-span-2`}
              value={c.unitId}
              onChange={(e) => onComponentChange(i, { unitId: e.target.value })}
              disabled={pending}
              aria-label={t("page.unit")}
            >
              <option value="">{t("page.unit")}</option>
              {unitOptions(c.itemId).map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
            <Input
              className="sm:col-span-2"
              value={c.quantity}
              onChange={(e) =>
                onComponentChange(i, { quantity: e.target.value })
              }
              placeholder={t("page.plannedQuantity")}
              aria-label={t("page.quantity")}
              disabled={pending}
            />
            <Button
              size="sm"
              variant="outline"
              className="sm:col-span-1"
              onClick={() => onRemoveComponent(i)}
              disabled={pending || components.length === 1}
            >
              ×
            </Button>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2 rounded-md border p-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">{t("page.costLines")}</h2>
          <Button
            size="sm"
            variant="outline"
            onClick={onAddCostLine}
            disabled={pending}
          >
            {t("page.addCostLine")}
          </Button>
        </div>
        {costLines.map((c, i) => (
          <div
            key={i}
            className="grid grid-cols-2 items-end gap-2 sm:grid-cols-12"
          >
            <select
              className={`${selectClass} sm:col-span-3`}
              value={c.costTypeId}
              onChange={(e) => onCostChange(i, { costTypeId: e.target.value })}
              disabled={pending}
              aria-label={t("page.costType")}
            >
              <option value="">{t("page.costType")}</option>
              {costTypeOptions.map((ct) => (
                <option key={ct.value} value={ct.value}>
                  {ct.label}
                </option>
              ))}
            </select>
            <Input
              className="sm:col-span-3"
              value={c.description}
              onChange={(e) => onCostChange(i, { description: e.target.value })}
              placeholder={t("page.description")}
              disabled={pending}
            />
            <Input
              className="sm:col-span-2"
              value={c.quantity}
              onChange={(e) => onCostChange(i, { quantity: e.target.value })}
              placeholder={t("page.quantity")}
              disabled={pending}
            />
            <Input
              className="sm:col-span-2"
              value={c.rate}
              onChange={(e) => onCostChange(i, { rate: e.target.value })}
              placeholder={t("page.rate")}
              disabled={pending}
            />
            <Input
              className="sm:col-span-1"
              value={c.amount}
              onChange={(e) => onCostChange(i, { amount: e.target.value })}
              placeholder={t("page.amount")}
              disabled={pending}
            />
            <label className="flex items-center gap-1 text-xs text-muted-foreground sm:col-span-1">
              <input
                type="checkbox"
                checked={c.scalesWithQty}
                onChange={(e) =>
                  onCostChange(i, { scalesWithQty: e.target.checked })
                }
              />
              ×
            </label>
          </div>
        ))}
      </div>

      {preview ? (
        <div className="flex flex-col gap-2 rounded-md border p-3 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">{t("page.preview")}</h2>
            <p className="text-xs text-muted-foreground">
              {t("page.estimateNote")}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">
                {t("page.materialCost")}
              </p>
              <p className="tabular-nums">
                {preview.estimatedMaterialCostMinor}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">
                {t("page.additionalCost")}
              </p>
              <p className="tabular-nums">
                {preview.estimatedAdditionalCostMinor}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">
                {t("page.totalCost")}
              </p>
              <p className="tabular-nums">{preview.estimatedTotalCostMinor}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">
                {t("page.available")}
              </p>
              <p className="tabular-nums">
                {preview.components.filter((c) => c.isAvailable).length}/
                {preview.components.length}
              </p>
            </div>
          </div>
          {preview.warnings.map((w, i) => (
            <p key={i} className="text-xs text-amber-600">
              {w}
            </p>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={onPreview} disabled={pending}>
          {t("page.preview")}
        </Button>
        {canWrite ? (
          <Button loading={saving} onClick={onSave}>
            {pending
              ? t("page.saving")
              : orderId
                ? t("page.save")
                : t("page.saveDraft")}
          </Button>
        ) : null}
        <Button variant="outline" onClick={onCancel}>
          {t("page.cancelOrder")}
        </Button>
      </div>
    </div>
  )
}
