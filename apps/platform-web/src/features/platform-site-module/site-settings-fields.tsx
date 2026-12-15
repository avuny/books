import { ArrowDown, ArrowUp, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"

import { MissingLocaleHint } from "./missing-locale"

/** A localized text field: the two locales the settings document stores, side by side. */
export function LocalizedField({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string
  value: { en?: string; ar?: string }
  disabled: boolean
  onChange: (next: { en?: string; ar?: string }) => void
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        <Input
          placeholder="en"
          value={value.en ?? ""}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, en: event.target.value })}
        />
        <Input
          placeholder="ar"
          dir="rtl"
          value={value.ar ?? ""}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, ar: event.target.value })}
        />
      </div>
      <MissingLocaleHint value={value} />
    </div>
  )
}

/**
 * Up, down and remove for one row of a list. Buttons rather than drag: the list stays usable from a
 * keyboard, and the platform admin has no drag dependency to add for this.
 */
export function RowControls({
  index,
  count,
  disabled,
  onMove,
  onRemove,
  removeLabel,
}: {
  index: number
  count: number
  disabled: boolean
  onMove: (to: number) => void
  onRemove: () => void
  removeLabel?: string
}) {
  const { t } = useTranslation("platform-admin")
  return (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled || index === 0}
        aria-label={t("site.settings.moveUp")}
        onClick={() => onMove(index - 1)}
      >
        <ArrowUp className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled || index === count - 1}
        aria-label={t("site.settings.moveDown")}
        onClick={() => onMove(index + 1)}
      >
        <ArrowDown className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled}
        aria-label={removeLabel ?? t("site.settings.remove")}
        onClick={onRemove}
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  )
}

/** One row's frame: what position it holds, and the controls that change it. */
export function RowHeader({
  position,
  index,
  count,
  disabled,
  onMove,
  onRemove,
  removeLabel,
}: {
  position: number
  index: number
  count: number
  disabled: boolean
  onMove: (to: number) => void
  onRemove: () => void
  removeLabel?: string
}) {
  const { t } = useTranslation("platform-admin")
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-muted-foreground">
        {t("site.settings.position", { position })}
      </span>
      <RowControls
        index={index}
        count={count}
        disabled={disabled}
        onMove={onMove}
        onRemove={onRemove}
        removeLabel={removeLabel}
      />
    </div>
  )
}
