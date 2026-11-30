import { useTranslation } from "react-i18next"
import { HEADER_RANGE_PRESETS, type DashboardSearch } from "../lib"

type Props = { value: DashboardSearch["range"]; onChange: (v: DashboardSearch["range"]) => void }

/** Pill tabs. A radiogroup so keyboard and screen readers get one choice out of the set. */
export function PeriodTabs({ value, onChange }: Props) {
  const { t } = useTranslation("dashboard")
  return (
    <div role="radiogroup" aria-label={t("ui.range.label")} className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-muted p-1">
      {HEADER_RANGE_PRESETS.map((r) => (
        <button key={r} type="button" role="radio" aria-checked={value === r} onClick={() => onChange(r)}
          className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${value === r ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
          {t(`ui.range.${r}`)}
        </button>
      ))}
    </div>
  )
}
