import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"

import { MissingLocaleHint } from "./missing-locale"
import { FormColumn } from "@/components/form-column"

/**
 * Typed forms for the landing blocks. The fields below mirror the schemas in
 * `@avuny/contracts/platform-admin/site-blocks.ts`; a field the schema does not have cannot be typed
 * here, and the server validates the document again on save.
 *
 * `rich_text` is edited as structured paragraphs and bullets elsewhere; until that editor lands the
 * block is listed but not editable here, which is visible rather than silent.
 */

type Row = Record<string, unknown>

type Field =
  | { kind: "localized"; key: string; label: string }
  | { kind: "text"; key: string; label: string }
  | { kind: "href"; key: string; label: string }
  | { kind: "date"; key: string; label: string }
  | { kind: "bool"; key: string; label: string }
  | { kind: "enum"; key: string; label: string; options: readonly string[] }
  | { kind: "media"; key: string; label: string }
  | { kind: "cta"; key: string; label: string }
  | { kind: "localizedList"; key: string; label: string }
  | { kind: "rows"; key: string; label: string; fields: Field[] }

const FIELDS: Record<string, Field[]> = {
  hero: [
    { kind: "localized", key: "headline", label: "Headline" },
    { kind: "localized", key: "subheadline", label: "Subheadline" },
    { kind: "cta", key: "primaryCta", label: "Primary call to action" },
    { kind: "cta", key: "secondaryCta", label: "Secondary call to action" },
    { kind: "media", key: "mediaId", label: "Image" },
    { kind: "localizedList", key: "badges", label: "Badges" },
  ],
  logo_strip: [
    {
      kind: "rows",
      key: "items",
      label: "Logos",
      fields: [
        { kind: "media", key: "mediaId", label: "Image" },
        { kind: "localized", key: "name", label: "Name" },
      ],
    },
  ],
  feature_grid: [
    { kind: "localized", key: "heading", label: "Heading" },
    {
      kind: "rows",
      key: "items",
      label: "Features",
      fields: [
        { kind: "text", key: "iconKey", label: "Icon key" },
        { kind: "localized", key: "title", label: "Title" },
        { kind: "localized", key: "text", label: "Text" },
      ],
    },
  ],
  module_showcase: [
    { kind: "localized", key: "heading", label: "Heading" },
    {
      kind: "rows",
      key: "tabs",
      label: "Tabs",
      fields: [
        { kind: "text", key: "moduleKey", label: "Module key" },
        { kind: "localized", key: "title", label: "Title" },
        { kind: "localized", key: "text", label: "Text" },
        { kind: "media", key: "mediaId", label: "Image" },
        { kind: "localizedList", key: "bullets", label: "Bullets" },
      ],
    },
  ],
  steps: [
    { kind: "localized", key: "heading", label: "Heading" },
    {
      kind: "rows",
      key: "items",
      label: "Steps",
      fields: [
        { kind: "localized", key: "title", label: "Title" },
        { kind: "localized", key: "text", label: "Text" },
      ],
    },
  ],
  stats: [
    {
      kind: "rows",
      key: "items",
      label: "Figures",
      fields: [
        { kind: "text", key: "value", label: "Value" },
        { kind: "localized", key: "label", label: "Label" },
        { kind: "date", key: "asOf", label: "As of" },
      ],
    },
  ],
  pricing: [
    { kind: "localized", key: "heading", label: "Heading" },
    { kind: "localized", key: "notes", label: "Notes" },
    {
      kind: "bool",
      key: "showIntervalToggle",
      label: "Show the interval toggle",
    },
    {
      kind: "enum",
      key: "defaultInterval",
      label: "Default interval",
      options: ["month", "year"],
    },
  ],
  comparison_table: [
    { kind: "localized", key: "heading", label: "Heading" },
    { kind: "localized", key: "notes", label: "Notes" },
    { kind: "localizedList", key: "groupOrder", label: "Group order" },
  ],
  faq: [
    { kind: "localized", key: "heading", label: "Heading" },
    {
      kind: "rows",
      key: "items",
      label: "Questions",
      fields: [
        { kind: "localized", key: "question", label: "Question" },
        { kind: "localized", key: "answer", label: "Answer" },
      ],
    },
  ],
  testimonial: [
    {
      kind: "rows",
      key: "items",
      label: "Testimonials",
      fields: [
        { kind: "localized", key: "quote", label: "Quote" },
        { kind: "text", key: "name", label: "Name" },
        { kind: "localized", key: "role", label: "Role" },
        { kind: "media", key: "mediaId", label: "Image" },
      ],
    },
  ],
  cta_banner: [
    { kind: "localized", key: "headline", label: "Headline" },
    { kind: "localized", key: "text", label: "Text" },
    { kind: "cta", key: "cta", label: "Call to action" },
  ],
}

const localized = (value: unknown): { en: string; ar: string } => {
  const record = (value ?? {}) as { en?: unknown; ar?: unknown }
  return {
    en: typeof record.en === "string" ? record.en : "",
    ar: typeof record.ar === "string" ? record.ar : "",
  }
}

const text = (value: unknown): string =>
  typeof value === "string" ? value : ""

/** A block whose type has no form here (rich_text) says so instead of showing an empty panel. */
export function hasBlockForm(type: string): boolean {
  return type in FIELDS
}

export function BlockForm({
  type,
  data,
  disabled,
  onSave,
  onCancel,
}: {
  type: string
  data: Row
  disabled: boolean
  onSave: (next: Row) => void
  onCancel: () => void
}) {
  const { t } = useTranslation("platform-admin")
  const [draft, setDraft] = useState<Row>(data)
  const fields = FIELDS[type] ?? []

  const set = (key: string, value: unknown) =>
    setDraft((current) => ({ ...current, [key]: value }))

  return (
    <FormColumn className="space-y-3 border-t border-border pt-3">
      {fields.map((field) => (
        <FieldInput
          key={field.key}
          field={field}
          value={draft[field.key]}
          disabled={disabled}
          onChange={(value) => set(field.key, value)}
        />
      ))}
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          disabled={disabled}
          onClick={() => onSave(draft)}
        >
          {t("site.editor.saveBlock")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={disabled}
          onClick={onCancel}
        >
          {t("site.editor.cancel")}
        </Button>
      </div>
    </FormColumn>
  )
}

function FieldInput({
  field,
  value,
  disabled,
  onChange,
}: {
  field: Field
  value: unknown
  disabled: boolean
  onChange: (value: unknown) => void
}) {
  const { t } = useTranslation("platform-admin")
  const label = <Label className="text-xs">{field.label}</Label>

  switch (field.kind) {
    case "localized": {
      const current = localized(value)
      return (
        <div className="space-y-1">
          {label}
          <div className="grid grid-cols-2 gap-2">
            <Input
              placeholder="en"
              value={current.en}
              disabled={disabled}
              onChange={(event) =>
                onChange({ ...current, en: event.target.value })
              }
            />
            <Input
              placeholder="ar"
              dir="rtl"
              value={current.ar}
              disabled={disabled}
              onChange={(event) =>
                onChange({ ...current, ar: event.target.value })
              }
            />
          </div>
          <MissingLocaleHint value={current} />
        </div>
      )
    }
    case "text":
    case "date":
    case "href":
      return (
        <div className="space-y-1">
          {label}
          <Input
            value={text(value)}
            disabled={disabled}
            placeholder={field.kind === "date" ? "YYYY-MM-DD" : undefined}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      )
    case "bool":
      return (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Checkbox
            checked={value === true}
            disabled={disabled}
            onCheckedChange={(checked) => onChange(checked === true)}
          />
          {field.label}
        </label>
      )
    case "enum":
      return (
        <div className="space-y-1">
          {label}
          <select
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            value={text(value)}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
          >
            {field.options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      )
    case "media":
      return (
        <div className="space-y-1">
          {label}
          <Input
            value={text(value)}
            disabled={disabled}
            placeholder={t("site.editor.mediaIdHint")}
            onChange={(event) => onChange(event.target.value || null)}
          />
        </div>
      )
    case "cta": {
      const current = (value ?? null) as Row | null
      return (
        <div className="space-y-1">
          {label}
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Checkbox
              checked={current !== null}
              disabled={disabled}
              onCheckedChange={(checked) =>
                onChange(
                  checked === true
                    ? { label: { en: "", ar: "" }, target: "" }
                    : null
                )
              }
            />
            {t("site.editor.useCta")}
          </label>
          {current ? (
            <div className="space-y-2 pl-6">
              <FieldInput
                field={{ kind: "localized", key: "label", label: "Label" }}
                value={current.label}
                disabled={disabled}
                onChange={(next) => onChange({ ...current, label: next })}
              />
              <FieldInput
                field={{ kind: "href", key: "target", label: "Target" }}
                value={current.target}
                disabled={disabled}
                onChange={(next) => onChange({ ...current, target: next })}
              />
            </div>
          ) : null}
        </div>
      )
    }
    case "localizedList": {
      const items = Array.isArray(value) ? value : []
      return (
        <div className="space-y-1">
          {label}
          {items.map((item, index) => (
            <div key={index} className="flex items-end gap-2">
              <div className="flex-1">
                <FieldInput
                  field={{
                    kind: "localized",
                    key: String(index),
                    label: field.label,
                  }}
                  value={item}
                  disabled={disabled}
                  onChange={(next) =>
                    onChange(items.map((old, i) => (i === index ? next : old)))
                  }
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={disabled}
                onClick={() => onChange(items.filter((_, i) => i !== index))}
              >
                {t("site.editor.remove")}
              </Button>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => onChange([...items, { en: "", ar: "" }])}
          >
            {t("site.editor.addItem")}
          </Button>
        </div>
      )
    }
    case "rows": {
      const rows = Array.isArray(value) ? (value as Row[]) : []
      const empty = () =>
        Object.fromEntries(
          field.fields.map((sub) => [
            sub.key,
            sub.kind === "localized"
              ? { en: "", ar: "" }
              : sub.kind === "bool"
                ? false
                : sub.kind === "rows" || sub.kind === "localizedList"
                  ? []
                  : sub.kind === "cta" || sub.kind === "media"
                    ? null
                    : "",
          ])
        )
      return (
        <div className="space-y-2">
          {label}
          {rows.map((row, index) => (
            <div
              key={index}
              className="space-y-2 rounded-md border border-border p-2"
            >
              {field.fields.map((sub) => (
                <FieldInput
                  key={sub.key}
                  field={sub}
                  value={row[sub.key]}
                  disabled={disabled}
                  onChange={(next) =>
                    onChange(
                      rows.map((old, i) =>
                        i === index ? { ...old, [sub.key]: next } : old
                      )
                    )
                  }
                />
              ))}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={disabled}
                onClick={() => onChange(rows.filter((_, i) => i !== index))}
              >
                {t("site.editor.remove")}
              </Button>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => onChange([...rows, empty()])}
          >
            {t("site.editor.addItem")}
          </Button>
        </div>
      )
    }
  }
}
