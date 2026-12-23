import { useState } from "react"
import { useTranslation } from "react-i18next"
import {
  HEADER_RANGE_PRESETS,
  isValidCustomRange,
  type DashboardSearch,
} from "../lib"

type Props = {
  value: DashboardSearch
  onChange: (next: DashboardSearch) => void
}

const iso = (d: Date) => d.toISOString().slice(0, 10)
const PILL =
  "whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
const INPUT =
  "h-8 rounded-full border border-border bg-background px-3 text-xs focus-visible:outline-2 focus-visible:outline-ring"

/** Pill tabs. A radiogroup so keyboard and screen readers get one choice out of the set. Custom adds two dates (UTC days, same as the API). */
export function PeriodTabs({ value, onChange }: Props) {
  const { t } = useTranslation("dashboard")
  const today = new Date()
  const [from, setFrom] = useState(
    value.from ?? iso(new Date(today.getTime() - 29 * 86_400_000))
  )
  const [to, setTo] = useState(value.to ?? iso(today))
  const valid = isValidCustomRange(from, to)
  const apply = (f: string, tt: string) => {
    setFrom(f)
    setTo(tt)
    if (isValidCustomRange(f, tt))
      onChange({ range: "custom", compare: value.compare, from: f, to: tt })
  }
  const pill = (active: boolean) =>
    `${PILL} ${active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`
  return (
    <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
      {/* #1067: at 390px the five pills are wider than the viewport, so the strip scrolled
          sideways and clipped "This year" to "Th" with nothing on screen saying it scrolled.
          Below `sm` the pills wrap onto a second line instead, and every label stays whole;
          from `sm` up the strip is one line again, where the scroll is the ordinary case. */}
      <div
        role="radiogroup"
        aria-label={t("ui.range.label")}
        className="inline-flex max-w-full flex-wrap gap-1 rounded-full bg-muted p-1 sm:flex-nowrap sm:overflow-x-auto"
      >
        {HEADER_RANGE_PRESETS.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={value.range === r}
            onClick={() => onChange({ range: r, compare: value.compare })}
            className={pill(value.range === r)}
          >
            {t(`ui.range.${r}`)}
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={value.range === "custom"}
          onClick={() => apply(from, to)}
          className={pill(value.range === "custom")}
        >
          {t("ui.range.custom")}
        </button>
      </div>
      {value.range === "custom" && (
        <div className="flex flex-wrap items-center gap-2 text-xs" dir="ltr">
          <input
            type="date"
            aria-label={t("ui.range.from")}
            value={from}
            max={to}
            onChange={(e) => apply(e.target.value, to)}
            className={INPUT}
          />
          <span aria-hidden>→</span>
          <input
            type="date"
            aria-label={t("ui.range.to")}
            value={to}
            min={from}
            onChange={(e) => apply(from, e.target.value)}
            className={INPUT}
          />
          {!valid && (
            <span role="alert" className="text-destructive">
              {t("ui.range.invalid")}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
