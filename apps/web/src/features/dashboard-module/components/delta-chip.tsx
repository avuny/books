import { useTranslation } from "react-i18next"
import { changeTone, formatDashboardChange } from "../lib"
import { ltr } from "./widget-card"

const TONE = {
  good: "bg-success/15 text-success",
  bad: "bg-destructive/15 text-[oklch(0.5_0.2_25)] dark:text-destructive",
  neutral: "bg-muted text-muted-foreground",
} as const

/** A small pill with the change against the previous period. Rises are good or bad depending on the widget. */
export function DeltaChip({
  id,
  changeBp,
}: {
  id: string
  changeBp: string | null
}) {
  const { t } = useTranslation("dashboard")
  if (changeBp === null) {
    return (
      <span
        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${TONE.neutral}`}
        data-tone="neutral"
        data-testid="delta-new"
      >
        {t("ui.new")}
      </span>
    )
  }
  const tone = changeTone(id, changeBp)
  const arrow =
    BigInt(changeBp) === 0n ? "" : BigInt(changeBp) > 0n ? "▲ " : "▼ "
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${TONE[tone]}`}
      data-tone={tone}
    >
      {ltr(`${arrow}${formatDashboardChange(changeBp)}`)}
    </span>
  )
}
