import { Checkbox } from "@workspace/ui/components/checkbox"
import { Input } from "@workspace/ui/components/input"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import { Badge } from "@workspace/ui/components/badge"

import { isFiniteOnlyLimit } from "@avuny/contracts/entitlement"
import { withValue, type EntryMap, type EntryValue } from "./plan-draft"

export type MatrixCatalog = {
  modules: {
    key: string
    label: string
    description: string
    isActive: boolean
  }[]
  features: {
    key: string
    label: string
    description: string
    valueType: string
    enumValues: string[]
    isActive: boolean
  }[]
  limits: {
    key: string
    label: string
    description: string
    unit: string
    isActive: boolean
  }[]
}

export type PlanMatrixCopy = {
  modules: string
  features: string
  limits: string
  limitHelp: string
  enumNone: string
  retired: string
}

type PlanMatrixProps = {
  catalog: MatrixCatalog
  value: EntryMap
  onChange: (next: EntryMap) => void
  disabled?: boolean
  copy: PlanMatrixCopy
}

/**
 * The plan matrix: one row per catalog key, grouped as modules, features and limits (A2-03).
 * Rows come only from the catalog, so a plan can never carry an unknown key (PA-R8). A missing
 * entry means off or not set. Pure UI: no API and no i18n.
 */
export function PlanMatrix({
  catalog,
  value,
  onChange,
  disabled,
  copy,
}: PlanMatrixProps) {
  const set = (key: string, next: EntryValue | null) =>
    onChange(withValue(value, key, next))
  // A retired key that a plan still carries stays visible so it can be removed.
  const visible = <T extends { key: string; isActive: boolean }>(rows: T[]) =>
    rows.filter((row) => row.isActive || row.key in value)

  return (
    <fieldset className="space-y-6" disabled={disabled}>
      <Section title={copy.modules}>
        {visible(catalog.modules).map((row) => (
          <Row
            key={row.key}
            label={row.label}
            hint={row.description}
            retired={!row.isActive}
            retiredLabel={copy.retired}
          >
            <Checkbox
              checked={value[row.key] === true}
              onCheckedChange={(checked) => set(row.key, checked === true)}
              aria-label={row.label}
            />
          </Row>
        ))}
      </Section>

      <Section title={copy.features}>
        {visible(catalog.features).map((row) => (
          <Row
            key={row.key}
            label={row.label}
            hint={row.description}
            retired={!row.isActive}
            retiredLabel={copy.retired}
          >
            {row.valueType === "enum" ? (
              <NativeSelect
                value={
                  typeof value[row.key] === "string"
                    ? String(value[row.key])
                    : ""
                }
                onChange={(e) => set(row.key, e.target.value || null)}
                aria-label={row.label}
              >
                <NativeSelectOption value="">
                  {copy.enumNone}
                </NativeSelectOption>
                {row.enumValues.map((v) => (
                  <NativeSelectOption key={v} value={v}>
                    {v}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            ) : (
              <Checkbox
                checked={value[row.key] === true}
                onCheckedChange={(checked) => set(row.key, checked === true)}
                aria-label={row.label}
              />
            )}
          </Row>
        ))}
      </Section>

      <Section title={copy.limits} help={copy.limitHelp}>
        {visible(catalog.limits).map((row) => (
          <Row
            key={row.key}
            label={`${row.label} (${row.unit})`}
            hint={row.description}
            retired={!row.isActive}
            retiredLabel={copy.retired}
          >
            <Input
              type="number"
              min={isFiniteOnlyLimit(row.key) ? 0 : -1}
              required={isFiniteOnlyLimit(row.key)}
              step={1}
              className="w-32"
              value={
                typeof value[row.key] === "number" ? String(value[row.key]) : ""
              }
              onChange={(e) => {
                // Storage and document limits are never unlimited: no -1, and never left empty.
                if (isFiniteOnlyLimit(row.key)) {
                  if (e.target.value === "") return
                  set(row.key, Math.max(0, Math.trunc(Number(e.target.value))))
                  return
                }
                set(
                  row.key,
                  e.target.value === ""
                    ? null
                    : Math.trunc(Number(e.target.value))
                )
              }}
              aria-label={row.label}
            />
          </Row>
        ))}
      </Section>
    </fieldset>
  )
}

function Section({
  title,
  help,
  children,
}: {
  title: string
  help?: string
  children: React.ReactNode
}) {
  const rows = Array.isArray(children) ? children.length : children ? 1 : 0
  if (rows === 0) return null
  return (
    <div className="space-y-2">
      <h2 className="text-sm font-medium text-foreground">{title}</h2>
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
      <div className="divide-y divide-border rounded-md border border-border">
        {children}
      </div>
    </div>
  )
}

function Row({
  label,
  hint,
  retired,
  retiredLabel,
  children,
}: {
  label: string
  hint: string
  retired: boolean
  retiredLabel: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-3 py-2">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-sm text-foreground">
          {label}
          {retired && <Badge variant="outline">{retiredLabel}</Badge>}
        </div>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  )
}
